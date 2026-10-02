SET statement_timeout = '0';

-- ============================================================
-- SECTION 1 : INDEX (idempotent)
-- ============================================================

-- Index on brawler_id columns for fast OR lookups
CREATE INDEX IF NOT EXISTS idx_db1_t1p1_bid ON "DATABS" (team1_player1_brawler_id);
CREATE INDEX IF NOT EXISTS idx_db1_t1p2_bid ON "DATABS" (team1_player2_brawler_id);
CREATE INDEX IF NOT EXISTS idx_db1_t1p3_bid ON "DATABS" (team1_player3_brawler_id);
CREATE INDEX IF NOT EXISTS idx_db1_t2p1_bid ON "DATABS" (team2_player1_brawler_id);
CREATE INDEX IF NOT EXISTS idx_db1_t2p2_bid ON "DATABS" (team2_player2_brawler_id);
CREATE INDEX IF NOT EXISTS idx_db1_t2p3_bid ON "DATABS" (team2_player3_brawler_id);

-- Composite index for type + date (re-used from 001 but safe)
CREATE INDEX IF NOT EXISTS idx_db1_type_date      ON "DATABS" (type, date DESC);
CREATE INDEX IF NOT EXISTS idx_db1_map_type_date  ON "DATABS" (map, type, date DESC);
CREATE INDEX IF NOT EXISTS idx_db1_mode_type_date ON "DATABS" (mode, type, date DESC);

-- ============================================================
-- SECTION 2 : FONCTION
-- ============================================================
CREATE OR REPLACE FUNCTION get_brawler_analytics(
  p_brawler_id    integer,
  p_map_name      text    DEFAULT 'all',
  p_mode          text    DEFAULT 'all',
  p_region        text    DEFAULT 'ALL',
  p_days          integer DEFAULT 30,
  p_start_date    date    DEFAULT NULL,
  p_end_date      date    DEFAULT NULL,
  p_decisive_only boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_start_date  date;
  v_end_date    date;
  v_brawler_str text := p_brawler_id::text;
  v_result      json;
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

  WITH

  -- ── 1. Base filter: all "DATABS" rows containing this brawler ──────────────────
  base AS MATERIALIZED (
    SELECT
      map,
      mode,
      team1_name,
      team2_name,
      date::date                                         AS match_date,
      (result_team1 = 'victory')                         AS team1_won,
      (result_team2 = 'victory')                         AS team2_won,
      (result_team1 = 'defeat')                          AS team1_lost,
      (result_team2 = 'defeat')                          AS team2_lost,
      -- Which team holds the brawler?
      (
        team1_player1_brawler_id = v_brawler_str OR
        team1_player2_brawler_id = v_brawler_str OR
        team1_player3_brawler_id = v_brawler_str
      )                                                  AS brawler_in_team1,
      -- Teammates (same side)
      CASE WHEN TRIM(team1_player1_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player1_brawler_id)::integer ELSE NULL END AS t1p1_id,
      team1_player1_brawler                              AS t1p1_name,
      CASE WHEN TRIM(team1_player2_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player2_brawler_id)::integer ELSE NULL END AS t1p2_id,
      team1_player2_brawler                              AS t1p2_name,
      CASE WHEN TRIM(team1_player3_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player3_brawler_id)::integer ELSE NULL END AS t1p3_id,
      team1_player3_brawler                              AS t1p3_name,
      CASE WHEN TRIM(team2_player1_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player1_brawler_id)::integer ELSE NULL END AS t2p1_id,
      team2_player1_brawler                              AS t2p1_name,
      CASE WHEN TRIM(team2_player2_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player2_brawler_id)::integer ELSE NULL END AS t2p2_id,
      team2_player2_brawler                              AS t2p2_name,
      CASE WHEN TRIM(team2_player3_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player3_brawler_id)::integer ELSE NULL END AS t2p3_id,
      team2_player3_brawler                              AS t2p3_name
    FROM "DATABS"
    WHERE
      type IN ('scrim', 'tournament')
      AND (
        team1_player1_brawler_id = v_brawler_str OR
        team1_player2_brawler_id = v_brawler_str OR
        team1_player3_brawler_id = v_brawler_str OR
        team2_player1_brawler_id = v_brawler_str OR
        team2_player2_brawler_id = v_brawler_str OR
        team2_player3_brawler_id = v_brawler_str
      )
      AND (
        UPPER(p_region) = 'ALL'
        OR UPPER(COALESCE(average_region_team1, '')) = UPPER(p_region)
        OR UPPER(COALESCE(average_region_team2, '')) = UPPER(p_region)
      )
      AND (v_start_date IS NULL OR date::date >= v_start_date)
      AND (v_end_date   IS NULL OR date::date <= v_end_date)
      AND (NOT p_decisive_only OR is_decisive_game = true)
  ),

  -- ── 2. Filtered view (map + mode) for contextual stats ─────────────────────
  filtered AS (
    SELECT *
    FROM base
    WHERE
      (LOWER(p_map_name) = 'all' OR map = p_map_name)
      AND (LOWER(p_mode) = 'all' OR mode = p_mode)
  ),

  -- ── 3. Overall stats ───────────────────────────────────────────────────────
  overall AS (
    SELECT
      COUNT(*)                                                   AS total_games,
      SUM(CASE WHEN brawler_in_team1 AND team1_won THEN 1
               WHEN NOT brawler_in_team1 AND team2_won THEN 1
               ELSE 0 END)                                       AS wins,
      SUM(CASE WHEN brawler_in_team1 AND team1_lost THEN 1
               WHEN NOT brawler_in_team1 AND team2_lost THEN 1
               ELSE 0 END)                                       AS losses
    FROM filtered
  ),

  -- ── 4. Global match count (for pickRate) ──────────────────────────────────
  global_count AS (
    SELECT COUNT(*) AS cnt
    FROM "DATABS"
    WHERE
      type IN ('scrim', 'tournament')
      AND (
        UPPER(p_region) = 'ALL'
        OR UPPER(COALESCE(average_region_team1, '')) = UPPER(p_region)
        OR UPPER(COALESCE(average_region_team2, '')) = UPPER(p_region)
      )
      AND (v_start_date IS NULL OR date::date >= v_start_date)
      AND (v_end_date   IS NULL OR date::date <= v_end_date)
      AND (NOT p_decisive_only OR is_decisive_game = true)
      AND (LOWER(p_map_name) = 'all' OR map = p_map_name)
      AND (LOWER(p_mode) = 'all' OR mode = p_mode)
  ),

  -- ── 5. Matchups "against" (x1) — opponent brawlers ───────────────────────
  -- When brawler is in team1, opponents are t2p1..t2p3; vice-versa
  opp_slots AS (
    SELECT
      CASE WHEN brawler_in_team1 THEN t2p1_id ELSE t1p1_id END AS opp_id,
      CASE WHEN brawler_in_team1 THEN t2p1_name ELSE t1p1_name END AS opp_name,
      CASE WHEN brawler_in_team1 THEN team2_won ELSE team1_won END AS opp_won,
      filtered.*
    FROM filtered
    WHERE (CASE WHEN brawler_in_team1 THEN t2p1_id ELSE t1p1_id END) IS NOT NULL
      AND (CASE WHEN brawler_in_team1 THEN t2p1_id ELSE t1p1_id END) != p_brawler_id
    UNION ALL
    SELECT
      CASE WHEN brawler_in_team1 THEN t2p2_id ELSE t1p2_id END,
      CASE WHEN brawler_in_team1 THEN t2p2_name ELSE t1p2_name END,
      CASE WHEN brawler_in_team1 THEN team2_won ELSE team1_won END,
      filtered.*
    FROM filtered
    WHERE (CASE WHEN brawler_in_team1 THEN t2p2_id ELSE t1p2_id END) IS NOT NULL
      AND (CASE WHEN brawler_in_team1 THEN t2p2_id ELSE t1p2_id END) != p_brawler_id
    UNION ALL
    SELECT
      CASE WHEN brawler_in_team1 THEN t2p3_id ELSE t1p3_id END,
      CASE WHEN brawler_in_team1 THEN t2p3_name ELSE t1p3_name END,
      CASE WHEN brawler_in_team1 THEN team2_won ELSE team1_won END,
      filtered.*
    FROM filtered
    WHERE (CASE WHEN brawler_in_team1 THEN t2p3_id ELSE t1p3_id END) IS NOT NULL
      AND (CASE WHEN brawler_in_team1 THEN t2p3_id ELSE t1p3_id END) != p_brawler_id
  ),
  against_stats AS (
    SELECT
      opp_id   AS brawler_id,
      MAX(opp_name) AS brawler_name,
      COUNT(*) AS games,
      SUM(CASE WHEN opp_won THEN 1 ELSE 0 END) AS wins
    FROM opp_slots
    GROUP BY opp_id
    HAVING COUNT(*) >= 1
    ORDER BY COUNT(*) DESC
  ),

  -- ── 6. Matchups "with" (x1) — teammate brawlers ──────────────────────────
  mate_slots AS (
    SELECT
      CASE WHEN brawler_in_team1 THEN t1p1_id ELSE t2p1_id END AS mate_id,
      CASE WHEN brawler_in_team1 THEN t1p1_name ELSE t2p1_name END AS mate_name,
      CASE WHEN brawler_in_team1 THEN team1_won ELSE team2_won END AS our_won,
      filtered.*
    FROM filtered
    WHERE (CASE WHEN brawler_in_team1 THEN t1p1_id ELSE t2p1_id END) IS NOT NULL
      AND (CASE WHEN brawler_in_team1 THEN t1p1_id ELSE t2p1_id END) != p_brawler_id
    UNION ALL
    SELECT
      CASE WHEN brawler_in_team1 THEN t1p2_id ELSE t2p2_id END,
      CASE WHEN brawler_in_team1 THEN t1p2_name ELSE t2p2_name END,
      CASE WHEN brawler_in_team1 THEN team1_won ELSE team2_won END,
      filtered.*
    FROM filtered
    WHERE (CASE WHEN brawler_in_team1 THEN t1p2_id ELSE t2p2_id END) IS NOT NULL
      AND (CASE WHEN brawler_in_team1 THEN t1p2_id ELSE t2p2_id END) != p_brawler_id
    UNION ALL
    SELECT
      CASE WHEN brawler_in_team1 THEN t1p3_id ELSE t2p3_id END,
      CASE WHEN brawler_in_team1 THEN t1p3_name ELSE t2p3_name END,
      CASE WHEN brawler_in_team1 THEN team1_won ELSE team2_won END,
      filtered.*
    FROM filtered
    WHERE (CASE WHEN brawler_in_team1 THEN t1p3_id ELSE t2p3_id END) IS NOT NULL
      AND (CASE WHEN brawler_in_team1 THEN t1p3_id ELSE t2p3_id END) != p_brawler_id
  ),
  with_stats AS (
    SELECT
      mate_id  AS brawler_id,
      MAX(mate_name) AS brawler_name,
      COUNT(*) AS games,
      SUM(CASE WHEN our_won THEN 1 ELSE 0 END) AS wins
    FROM mate_slots
    GROUP BY mate_id
    HAVING COUNT(*) >= 1
    ORDER BY COUNT(*) DESC
  ),

  -- ── 7. Mode stats (using all base matches, not filtered by map/mode) ───────
  mode_stats AS (
    SELECT
      mode,
      COUNT(*) AS games,
      SUM(CASE WHEN brawler_in_team1 AND team1_won THEN 1
               WHEN NOT brawler_in_team1 AND team2_won THEN 1
               ELSE 0 END) AS wins
    FROM base
    GROUP BY mode
    HAVING COUNT(*) >= 3
    ORDER BY games DESC
  ),

  -- ── 8. Map stats (using all base matches) ──────────────────────────────────
  map_stats AS (
    SELECT
      map AS map_name,
      MAX(mode) AS mode,
      COUNT(*) AS games,
      SUM(CASE WHEN brawler_in_team1 AND team1_won THEN 1
               WHEN NOT brawler_in_team1 AND team2_won THEN 1
               ELSE 0 END) AS wins,
      SUM(CASE WHEN brawler_in_team1 AND team1_lost THEN 1
               WHEN NOT brawler_in_team1 AND team2_lost THEN 1
               ELSE 0 END) AS losses
    FROM base
    GROUP BY map
    HAVING COUNT(*) >= 3
    ORDER BY games DESC
  ),

  -- ── 9. Time series (weekly, using filtered matches) ──────────────────────
  -- Granularity: daily if range <= 60 days, else weekly (ISO week)
  team_stats AS (
    SELECT
      TRIM(CASE WHEN brawler_in_team1 THEN team1_name ELSE team2_name END) AS team_name,
      COUNT(*) AS games,
      SUM(CASE WHEN brawler_in_team1 AND team1_won THEN 1
               WHEN NOT brawler_in_team1 AND team2_won THEN 1
               ELSE 0 END) AS wins
    FROM base
    WHERE
      NULLIF(TRIM(CASE WHEN brawler_in_team1 THEN team1_name ELSE team2_name END), '') IS NOT NULL
      AND TRIM(CASE WHEN brawler_in_team1 THEN team1_name ELSE team2_name END) != '//'
      AND LOWER(TRIM(CASE WHEN brawler_in_team1 THEN team1_name ELSE team2_name END)) != 'unknown'
    GROUP BY 1
    HAVING COUNT(*) >= 1
    ORDER BY games DESC
  ),

  time_series AS (
    SELECT
      CASE
        WHEN (v_end_date - v_start_date) <= 60 OR v_start_date IS NULL
          THEN match_date::text
        ELSE
          -- ISO week start (Monday)
          (match_date - EXTRACT(DOW FROM match_date)::integer + 1)::date::text
      END AS period,
      COUNT(*) AS games,
      SUM(CASE WHEN brawler_in_team1 AND team1_won THEN 1
               WHEN NOT brawler_in_team1 AND team2_won THEN 1
               ELSE 0 END) AS wins
    FROM filtered
    GROUP BY 1
    ORDER BY 1
  )

  SELECT json_build_object(
    'overall', (
      SELECT json_build_object(
        'totalGames', COALESCE(total_games, 0),
        'wins',       COALESCE(wins, 0),
        'losses',     COALESCE(losses, 0),
        'winRate',    CASE WHEN COALESCE(total_games, 0) > 0
                        THEN ROUND((wins::numeric / total_games) * 100, 2)
                        ELSE 0 END
      ) FROM overall
    ),
    'globalStats', (
      SELECT json_build_object(
        'totalGames', COALESCE(gc.cnt, 0),
        'pickRate',   CASE WHEN COALESCE(gc.cnt, 0) > 0
                        THEN ROUND((o.total_games::numeric / gc.cnt) * 100, 2)
                        ELSE 0 END,
        'banRate',    0
      )
      FROM overall o, global_count gc
    ),
    'against', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'brawlerId',   brawler_id,
          'brawlerName', brawler_name,
          'brawlerIds',  json_build_array(brawler_id),
          'brawlerNames',json_build_array(brawler_name),
          'games',       games,
          'wins',        wins,
          'losses',      games - wins,
          'winRate',     CASE WHEN games > 0 THEN ROUND((wins::numeric / games) * 100, 2) ELSE 0 END,
          'trend',       CASE WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) > 55 THEN 'up'
                              WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) < 45 THEN 'down'
                              ELSE 'stable' END,
          'change',      0
        ) ORDER BY games DESC
      ), '[]'::json)
      FROM against_stats
    ),
    'with', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'brawlerId',   brawler_id,
          'brawlerName', brawler_name,
          'brawlerIds',  json_build_array(brawler_id),
          'brawlerNames',json_build_array(brawler_name),
          'games',       games,
          'wins',        wins,
          'losses',      games - wins,
          'winRate',     CASE WHEN games > 0 THEN ROUND((wins::numeric / games) * 100, 2) ELSE 0 END,
          'trend',       CASE WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) > 55 THEN 'up'
                              WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) < 45 THEN 'down'
                              ELSE 'stable' END,
          'change',      0
        ) ORDER BY games DESC
      ), '[]'::json)
      FROM with_stats
    ),
    'modeStats', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'mode',        mode,
          'games',       games,
          'wins',        wins,
          'winRate',     CASE WHEN games > 0 THEN ROUND((wins::numeric / games) * 100, 2) ELSE 0 END,
          'pickRate',    ROUND((games::numeric / NULLIF((SELECT SUM(games) FROM mode_stats), 0)) * 100, 2),
          'performance', CASE
            WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) > 55 THEN 'excellent'
            WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) > 50 THEN 'good'
            WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) >= 45 THEN 'average'
            ELSE 'poor' END
        ) ORDER BY games DESC
      ), '[]'::json)
      FROM mode_stats
    ),
    'mapStats', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'mapName',     map_name,
          'mode',        mode,
          'games',       games,
          'wins',        wins,
          'losses',      losses,
          'draws',       games - wins - losses,
          'winRate',     CASE WHEN games > 0 THEN ROUND((wins::numeric / games) * 100, 2) ELSE 0 END,
          'pickRate',    ROUND((games::numeric / NULLIF((SELECT SUM(games) FROM map_stats), 0)) * 100, 2),
          'performance', CASE
            WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) > 55 THEN 'excellent'
            WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) > 50 THEN 'good'
            WHEN ROUND((wins::numeric / NULLIF(games,0)) * 100, 2) >= 45 THEN 'average'
            ELSE 'poor' END
        ) ORDER BY games DESC
      ), '[]'::json)
      FROM map_stats
    ),
    'teamStats', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'teamName', team_name,
          'games',    games,
          'wins',     wins,
          'winRate',  CASE WHEN games > 0 THEN ROUND((wins::numeric / games) * 100, 2) ELSE 0 END
        ) ORDER BY games DESC
      ), '[]'::json)
      FROM team_stats
    ),
    'timeSeries', (
      SELECT COALESCE(json_agg(
        json_build_object(
          'date',    period,
          'usage',   games,
          'winRate', CASE WHEN games > 0 THEN ROUND((wins::numeric / games) * 100, 2) ELSE 0 END,
          'banRate', 0
        ) ORDER BY period ASC
      ), '[]'::json)
      FROM time_series
    ),
    'totalMatchesAnalyzed', (SELECT COALESCE(total_games, 0) FROM overall)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ============================================================
-- SECTION 3 : PERMISSIONS
-- ============================================================
GRANT EXECUTE ON FUNCTION get_brawler_analytics(integer, text, text, text, integer, date, date, boolean)
  TO anon, authenticated;

-- update v1.1
