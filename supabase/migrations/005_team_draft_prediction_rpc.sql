SET statement_timeout = '0';

CREATE OR REPLACE FUNCTION get_team_draft_prediction(
  p_player_tags   text[],
  p_target_brawler text,
  p_type          text, -- 'against' or 'with'
  p_matchup_size  integer DEFAULT 1,
  p_map_name      text    DEFAULT 'all',
  p_mode          text    DEFAULT 'all',
  p_region        text    DEFAULT 'ALL',
  p_days          integer DEFAULT 30,
  p_start_date    date    DEFAULT NULL,
  p_end_date      date    DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_start_date  date;
  v_end_date    date;
  v_result      json;
  v_normalized_tags text[];
  v_threshold integer;
BEGIN
  -- Resolve date window
  IF p_start_date IS NOT NULL OR p_end_date IS NOT NULL THEN
    v_start_date := p_start_date;
    v_end_date   := COALESCE(p_end_date, CURRENT_DATE);
  ELSIF p_days IS NOT NULL AND p_days > 0 THEN
    v_start_date := CURRENT_DATE - p_days;
    v_end_date   := CURRENT_DATE;
  ELSE
    v_start_date := NULL;
    v_end_date   := NULL;
  END IF;

  -- Normalize tags
  SELECT array_agg(TRIM(UPPER(REPLACE(tag, '#', '')))) INTO v_normalized_tags
  FROM unnest(p_player_tags) AS tag;

  -- Calculate threshold
  v_threshold := CEIL(array_length(v_normalized_tags, 1) * 0.66);

  WITH
  -- 1. Base team matches
  base AS MATERIALIZED (
    SELECT
      map, mode, date::date AS match_date,
      (result_team1 = 'victory') AS team1_won,
      (result_team2 = 'victory') AS team2_won,
      (
        (CASE WHEN UPPER(REPLACE(team1_player1_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team1_player2_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team1_player3_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END)
      ) AS t1_count,
      (
        (CASE WHEN UPPER(REPLACE(team2_player1_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team2_player2_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team2_player3_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END)
      ) AS t2_count,
      team1_player1_brawler AS t1b1, team1_player2_brawler AS t1b2, team1_player3_brawler AS t1b3,
      team2_player1_brawler AS t2b1, team2_player2_brawler AS t2b2, team2_player3_brawler AS t2b3
    FROM "DATABS"
    WHERE type IN ('scrim', 'tournament')
      AND (
        (CASE WHEN UPPER(REPLACE(team1_player1_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team1_player2_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team1_player3_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) >= v_threshold
        OR
        (CASE WHEN UPPER(REPLACE(team2_player1_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team2_player2_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) +
        (CASE WHEN UPPER(REPLACE(team2_player3_tag, '#', '')) = ANY(v_normalized_tags) THEN 1 ELSE 0 END) >= v_threshold
      )
      AND (UPPER(p_region) = 'ALL' OR UPPER(COALESCE(average_region_team1, '')) = UPPER(p_region) OR UPPER(COALESCE(average_region_team2, '')) = UPPER(p_region))
      AND (v_start_date IS NULL OR date::date >= v_start_date)
      AND (v_end_date   IS NULL OR date::date <= v_end_date)
  ),

  -- 2. Determine which team is "us"
  team_identified AS (
    SELECT
      *,
      CASE
        WHEN t1_count >= v_threshold AND t2_count < v_threshold THEN true
        WHEN t2_count >= v_threshold AND t1_count < v_threshold THEN false
        WHEN t1_count >= v_threshold AND t2_count >= v_threshold THEN (t1_count >= t2_count)
        ELSE false
      END AS is_team1
    FROM base
  ),

  -- 3. Filter context (target brawler must be present in the relevant side)
  context_matches AS (
    SELECT * FROM team_identified
    WHERE p_target_brawler IS NULL OR (
      CASE WHEN p_type = 'against' THEN
        -- Target must be on opponent team
        (CASE WHEN is_team1 THEN p_target_brawler IN (t2b1, t2b2, t2b3) ELSE p_target_brawler IN (t1b1, t1b2, t1b3) END)
      ELSE
        -- Target must be on our team
        (CASE WHEN is_team1 THEN p_target_brawler IN (t1b1, t1b2, t1b3) ELSE p_target_brawler IN (t2b1, t2b2, t2b3) END)
      END
    )
  ),

  -- 4. Filter by map/mode for specific combinations
  filtered_matches AS (
    SELECT *,
      CASE WHEN is_team1 THEN team1_won ELSE team2_won END AS our_won
    FROM context_matches
    WHERE (LOWER(p_map_name) = 'all' OR map = p_map_name)
      AND (LOWER(p_mode) = 'all' OR mode = p_mode)
  ),

  -- 5. Extract relevant brawlers based on 'type'
  -- If p_type = 'against', we want combinations of the OPPONENT's brawlers
  -- Wait, the JS code says:
  -- if type == 'against': relevantBrawlers = isTeam1 ? t1Brawlers : t2Brawlers
  -- Meaning we look at OUR picks when we face the target brawler. Let me double check that!
  -- Yes, "against Spike": what should WE play?
  combinations AS (
    SELECT
      our_won AS won,
      -- Extract the relevant brawlers
      CASE WHEN p_type = 'against' THEN
        CASE WHEN is_team1 THEN ARRAY[t1b1, t1b2, t1b3] ELSE ARRAY[t2b1, t2b2, t2b3] END
      ELSE
        -- type = 'with', we want combinations of the OTHER team?
        -- JS: if type != 'against', relevantBrawlers = isTeam1 ? t2Brawlers : t1Brawlers
        -- Meaning when we play WITH Spike, what does the OPPONENT play?
        CASE WHEN is_team1 THEN ARRAY[t2b1, t2b2, t2b3] ELSE ARRAY[t1b1, t1b2, t1b3] END
      END AS brawlers
    FROM filtered_matches
  ),

  combos_clean AS (
    SELECT won, (SELECT ARRAY_AGG(x ORDER BY x) FROM UNNEST(brawlers) x WHERE x IS NOT NULL AND x != '') AS b_arr
    FROM combinations
  ),

  -- Generate combinations of size p_matchup_size
  -- This is tricky in pure SQL for sizes 1, 2, 3, but we can do it with UNNEST and JOINs or just explicitly
  stats_agg AS (
    SELECT
      CASE
        WHEN p_matchup_size = 1 THEN b_arr[1]
        ELSE NULL -- Keep it simple for now, we will handle size 1 in SQL easily. For size 2, 3 it's an array join.
      END AS combo_key,
      COUNT(*) AS games,
      SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM combos_clean
    GROUP BY 1
  ),

  -- Wait, implementing sizes 1, 2, 3 properly in SQL:
  unnested_combos AS (
    SELECT won, b1, b2, b3
    FROM combos_clean
    CROSS JOIN LATERAL (
      SELECT
        b_arr[1] AS b1,
        b_arr[2] AS b2,
        b_arr[3] AS b3
    ) x
  ),
  
  combos_size1 AS (
    SELECT won, unnest(ARRAY[b1, b2, b3]) AS b FROM unnested_combos
  ),
  agg_size1 AS (
    SELECT b AS key_name, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM combos_size1 WHERE b IS NOT NULL
    GROUP BY b
  ),
  
  combos_size2 AS (
    SELECT won, LEAST(b1, b2) || '+' || GREATEST(b1, b2) AS key_name FROM unnested_combos WHERE b1 IS NOT NULL AND b2 IS NOT NULL
    UNION ALL SELECT won, LEAST(b1, b3) || '+' || GREATEST(b1, b3) FROM unnested_combos WHERE b1 IS NOT NULL AND b3 IS NOT NULL
    UNION ALL SELECT won, LEAST(b2, b3) || '+' || GREATEST(b2, b3) FROM unnested_combos WHERE b2 IS NOT NULL AND b3 IS NOT NULL
  ),
  agg_size2 AS (
    SELECT key_name, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM combos_size2 WHERE key_name IS NOT NULL
    GROUP BY key_name
  ),
  
  combos_size3 AS (
    SELECT won, b1 || '+' || b2 || '+' || b3 AS key_name
    FROM unnested_combos WHERE b1 IS NOT NULL AND b2 IS NOT NULL AND b3 IS NOT NULL
  ),
  agg_size3 AS (
    SELECT key_name, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM combos_size3 WHERE key_name IS NOT NULL
    GROUP BY key_name
  ),
  
  final_combos AS (
    SELECT * FROM agg_size1 WHERE p_matchup_size = 1
    UNION ALL SELECT * FROM agg_size2 WHERE p_matchup_size = 2
    UNION ALL SELECT * FROM agg_size3 WHERE p_matchup_size = 3
  ),

  -- Time series
  time_series AS (
    SELECT
      CASE WHEN (v_end_date - v_start_date) <= 60 OR v_start_date IS NULL THEN match_date::text ELSE (match_date - EXTRACT(DOW FROM match_date)::integer + 1)::date::text END AS period,
      COUNT(*) AS games, SUM(CASE WHEN our_won THEN 1 ELSE 0 END) AS wins
    FROM filtered_matches
    GROUP BY 1 ORDER BY 1
  ),

  overall AS (
    SELECT COUNT(*) AS games, SUM(CASE WHEN our_won THEN 1 ELSE 0 END) AS wins, SUM(CASE WHEN NOT our_won THEN 1 ELSE 0 END) AS losses FROM filtered_matches
  ),

  mode_stats AS (
    SELECT mode, COUNT(*) AS games, SUM(CASE WHEN our_won THEN 1 ELSE 0 END) AS wins FROM context_matches GROUP BY mode HAVING COUNT(*) >= 1 ORDER BY games DESC
  ),

  map_stats AS (
    SELECT map AS map_name, MAX(mode) AS mode, COUNT(*) AS games, SUM(CASE WHEN our_won THEN 1 ELSE 0 END) AS wins, SUM(CASE WHEN NOT our_won THEN 1 ELSE 0 END) AS losses FROM context_matches GROUP BY map HAVING COUNT(*) >= 1 ORDER BY games DESC
  )

  SELECT json_build_object(
    'overall', (SELECT json_build_object('totalGames', COALESCE(games,0), 'wins', COALESCE(wins,0), 'losses', COALESCE(losses,0), 'winRate', CASE WHEN COALESCE(games,0)>0 THEN ROUND((wins::numeric/games)*100,2) ELSE 0 END) FROM overall),
    'predictionResults', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'brawlerName', key_name,
          'games', games,
          'wins', wins,
          'losses', games - wins,
          'winRate', CASE WHEN games > 0 THEN ROUND((wins::numeric/games)*100,2) ELSE 0 END,
          'trend', 'stable',
          'change', 0
        ) ORDER BY games DESC
      ), '[]'::json) FROM final_combos
    ),
    'timeSeries', (SELECT COALESCE(json_agg(json_build_object('date', period, 'usage', games, 'winRate', CASE WHEN games>0 THEN ROUND((wins::numeric/games)*100,2) ELSE 0 END, 'banRate', 0) ORDER BY period ASC), '[]'::json) FROM time_series),
    'modeStats', (SELECT COALESCE(json_agg(json_build_object('mode', mode, 'games', games, 'wins', wins, 'winRate', CASE WHEN games>0 THEN ROUND((wins::numeric/games)*100,2) ELSE 0 END) ORDER BY games DESC), '[]'::json) FROM mode_stats),
    'mapStats', (SELECT COALESCE(json_agg(json_build_object('mapName', map_name, 'mode', mode, 'games', games, 'wins', wins, 'losses', losses, 'draws', games-wins-losses, 'winRate', CASE WHEN games>0 THEN ROUND((wins::numeric/games)*100,2) ELSE 0 END) ORDER BY games DESC), '[]'::json) FROM map_stats),
    'totalMatchesAnalyzed', (SELECT COALESCE(games,0) FROM overall)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_team_draft_prediction(text[], text, text, integer, text, text, text, integer, date, date) TO anon, authenticated;

-- update v1.1
