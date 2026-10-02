SET statement_timeout = '0';

CREATE OR REPLACE FUNCTION get_draft_prediction_stats(
  p_map_name      text    DEFAULT 'all',
  p_mode          text    DEFAULT 'all',
  p_start_date    date    DEFAULT NULL,
  p_end_date      date    DEFAULT NULL,
  p_limit         integer DEFAULT 2000
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_result json;
BEGIN
  WITH
  -- 1. Fetch recent matches based on filters (Limit applied per level conceptually, or globally. We'll do it globally for the filters provided)
  -- Wait, the original JS fetches 2000 rows for map, 2000 for mode, 2000 globally.
  -- To do this efficiently, we can fetch up to 2000 rows matching the specific map/mode,
  -- but DraftPrediction uses global and mode stats as well.
  -- Let's just fetch up to 2000 rows globally, and JS can filter for mode/map?
  -- No, if we only fetch 2000 globally, there might be 0 matches for a specific map.
  -- The original JS makes 3 separate queries: map, mode, global.
  -- Let's do the same in SQL: 3 CTEs.

  global_matches AS (
    SELECT * FROM "DATABS"
    WHERE type IN ('scrim', 'tournament')
      AND (p_start_date IS NULL OR date::date >= p_start_date)
      AND (p_end_date IS NULL OR date::date <= p_end_date)
    ORDER BY date DESC
    LIMIT p_limit
  ),
  
  mode_matches AS (
    SELECT * FROM "DATABS"
    WHERE type IN ('scrim', 'tournament')
      AND (p_start_date IS NULL OR date::date >= p_start_date)
      AND (p_end_date IS NULL OR date::date <= p_end_date)
      AND (LOWER(p_mode) = 'all' OR mode = p_mode)
    ORDER BY date DESC
    LIMIT p_limit
  ),
  
  map_matches AS (
    SELECT * FROM "DATABS"
    WHERE type IN ('scrim', 'tournament')
      AND (p_start_date IS NULL OR date::date >= p_start_date)
      AND (p_end_date IS NULL OR date::date <= p_end_date)
      AND (LOWER(p_map_name) = 'all' OR map = p_map_name)
      AND (LOWER(p_mode) = 'all' OR mode = p_mode)
    ORDER BY date DESC
    LIMIT p_limit
  ),

  -- Extract brawlers for all 3 levels
  -- To avoid repeating code, we can UNION ALL with a "level" tag
  all_matches AS (
    SELECT 'global' AS lvl, m.* FROM global_matches m
    UNION ALL
    SELECT 'mode' AS lvl, m.* FROM mode_matches m
    UNION ALL
    SELECT 'map' AS lvl, m.* FROM map_matches m
  ),

  -- Normalized brawlers per match/team
  teams AS (
    SELECT
      lvl, match_hash, map, mode,
      1 AS team_num,
      (result_team1 = 'victory') AS won,
      CASE WHEN TRIM(team1_player1_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player1_brawler_id)::integer ELSE NULL END AS b1,
      CASE WHEN TRIM(team1_player2_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player2_brawler_id)::integer ELSE NULL END AS b2,
      CASE WHEN TRIM(team1_player3_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player3_brawler_id)::integer ELSE NULL END AS b3
    FROM all_matches
    UNION ALL
    SELECT
      lvl, match_hash, map, mode,
      2 AS team_num,
      (result_team2 = 'victory') AS won,
      CASE WHEN TRIM(team2_player1_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player1_brawler_id)::integer ELSE NULL END AS b1,
      CASE WHEN TRIM(team2_player2_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player2_brawler_id)::integer ELSE NULL END AS b2,
      CASE WHEN TRIM(team2_player3_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player3_brawler_id)::integer ELSE NULL END AS b3
    FROM all_matches
  ),

  -- Brawler stats
  brawler_unnest AS (
    SELECT lvl, match_hash, won, b1 AS brawler_id FROM teams WHERE b1 IS NOT NULL
    UNION ALL
    SELECT lvl, match_hash, won, b2 FROM teams WHERE b2 IS NOT NULL
    UNION ALL
    SELECT lvl, match_hash, won, b3 FROM teams WHERE b3 IS NOT NULL
  ),
  brawler_stats AS (
    SELECT lvl, brawler_id, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM brawler_unnest
    GROUP BY lvl, brawler_id
  ),

  -- Synergy stats (pairs on same team)
  synergy_pairs AS (
    SELECT lvl, match_hash, won, LEAST(b1, b2) AS id1, GREATEST(b1, b2) AS id2 FROM teams WHERE b1 IS NOT NULL AND b2 IS NOT NULL AND b1 != b2
    UNION ALL
    SELECT lvl, match_hash, won, LEAST(b1, b3), GREATEST(b1, b3) FROM teams WHERE b1 IS NOT NULL AND b3 IS NOT NULL AND b1 != b3
    UNION ALL
    SELECT lvl, match_hash, won, LEAST(b2, b3), GREATEST(b2, b3) FROM teams WHERE b2 IS NOT NULL AND b3 IS NOT NULL AND b2 != b3
  ),
  synergy_stats AS (
    SELECT lvl, id1, id2, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM synergy_pairs
    GROUP BY lvl, id1, id2
  ),

  -- Counter stats (pairs on opposite teams)
  -- Join team 1 and team 2 on match_hash
  counters_raw AS (
    SELECT
      t1.lvl, t1.won AS t1_won,
      v1.b_id AS p1_id, v2.b_id AS p2_id
    FROM teams t1
    JOIN teams t2 ON t1.match_hash = t2.match_hash AND t1.lvl = t2.lvl AND t1.team_num = 1 AND t2.team_num = 2
    CROSS JOIN LATERAL (VALUES (t1.b1), (t1.b2), (t1.b3)) AS v1(b_id)
    CROSS JOIN LATERAL (VALUES (t2.b1), (t2.b2), (t2.b3)) AS v2(b_id)
    WHERE v1.b_id IS NOT NULL AND v2.b_id IS NOT NULL
  ),
  -- A counter row means: from perspective of p_id, facing o_id, did p_id win?
  counter_perspectives AS (
    SELECT lvl, p1_id AS p_id, p2_id AS o_id, t1_won AS won FROM counters_raw
    UNION ALL
    SELECT lvl, p2_id AS p_id, p1_id AS o_id, NOT t1_won AS won FROM counters_raw
  ),
  counter_stats AS (
    SELECT lvl, p_id, o_id, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM counter_perspectives
    GROUP BY lvl, p_id, o_id
  ),

  -- Trio stats (only for map level)
  trios AS (
    SELECT
      lvl, won,
      -- sorting the 3 IDs
      (SELECT ARRAY_AGG(x ORDER BY x) FROM UNNEST(ARRAY[b1,b2,b3]) x) AS trio_arr
    FROM teams
    WHERE lvl = 'map' AND b1 IS NOT NULL AND b2 IS NOT NULL AND b3 IS NOT NULL
  ),
  trio_stats AS (
    SELECT trio_arr[1] AS id1, trio_arr[2] AS id2, trio_arr[3] AS id3, COUNT(*) AS games, SUM(CASE WHEN won THEN 1 ELSE 0 END) AS wins
    FROM trios
    GROUP BY trio_arr
  )

  -- Aggregate all into JSON
  SELECT json_build_object(
    'brawlers', (SELECT json_agg(json_build_object('lvl', lvl, 'id', brawler_id, 'games', games, 'wins', wins)) FROM brawler_stats),
    'synergies', (SELECT json_agg(json_build_object('lvl', lvl, 'id1', id1, 'id2', id2, 'games', games, 'wins', wins)) FROM synergy_stats),
    'counters', (SELECT json_agg(json_build_object('lvl', lvl, 'p_id', p_id, 'o_id', o_id, 'games', games, 'wins', wins)) FROM counter_stats),
    'trios', (SELECT json_agg(json_build_object('id1', id1, 'id2', id2, 'id3', id3, 'games', games, 'wins', wins)) FROM trio_stats)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_draft_prediction_stats(text, text, date, date, integer) TO anon, authenticated;

-- update v1.1
