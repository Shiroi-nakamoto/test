SET statement_timeout = '0';

-- SECTION 1 : INDEX
CREATE INDEX IF NOT EXISTS idx_db1_map_type_date
  ON "DATABS" (map, type, date DESC);

CREATE INDEX IF NOT EXISTS idx_db1_type_date
  ON "DATABS" (type, date DESC);

CREATE INDEX IF NOT EXISTS idx_db1_region_team1
  ON "DATABS" (UPPER(average_region_team1));

CREATE INDEX IF NOT EXISTS idx_db1_region_team2
  ON "DATABS" (UPPER(average_region_team2));

CREATE INDEX IF NOT EXISTS idx_db2_map_date
  ON db2 (map_name, match_date DESC);

CREATE INDEX IF NOT EXISTS idx_db2_match_date
  ON db2 (match_date DESC);

-- SECTION 2 : FONCTION
CREATE OR REPLACE FUNCTION get_map_brawler_analytics(
  p_map_name   text    DEFAULT 'all',
  p_region     text    DEFAULT 'ALL',
  p_days       integer DEFAULT 30,
  p_start_date date    DEFAULT NULL,
  p_end_date   date    DEFAULT NULL,
  p_decisive_only boolean DEFAULT false
)
RETURNS TABLE (
  brawler_id            integer,
  brawler_name          text,
  wins                  bigint,
  games                 bigint,
  bans                  bigint,
  total_map_matches     bigint,
  total_map_ban_matches bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  v_start_date date;
  v_end_date   date;
BEGIN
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

  RETURN QUERY
  WITH
  filtered_matches AS MATERIALIZED (
    SELECT
      CASE WHEN TRIM(team1_player1_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player1_brawler_id)::integer ELSE NULL END AS b1_id,
      team1_player1_brawler                              AS b1_name,
      CASE WHEN TRIM(team1_player2_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player2_brawler_id)::integer ELSE NULL END AS b2_id,
      team1_player2_brawler                              AS b2_name,
      CASE WHEN TRIM(team1_player3_brawler_id) ~ '^[0-9]+$' THEN TRIM(team1_player3_brawler_id)::integer ELSE NULL END AS b3_id,
      team1_player3_brawler                              AS b3_name,
      CASE WHEN TRIM(team2_player1_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player1_brawler_id)::integer ELSE NULL END AS b4_id,
      team2_player1_brawler                              AS b4_name,
      CASE WHEN TRIM(team2_player2_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player2_brawler_id)::integer ELSE NULL END AS b5_id,
      team2_player2_brawler                              AS b5_name,
      CASE WHEN TRIM(team2_player3_brawler_id) ~ '^[0-9]+$' THEN TRIM(team2_player3_brawler_id)::integer ELSE NULL END AS b6_id,
      team2_player3_brawler                              AS b6_name,
      (result_team1 = 'victory')                         AS team1_won,
      (result_team2 = 'victory')                         AS team2_won
    FROM "DATABS"
    WHERE
      type IN ('scrim', 'tournament')
      AND (LOWER(p_map_name) = 'all' OR map = p_map_name)
      AND (
        UPPER(p_region) = 'ALL'
        OR UPPER(COALESCE(average_region_team1, '')) = UPPER(p_region)
        OR UPPER(COALESCE(average_region_team2, '')) = UPPER(p_region)
      )
      AND (v_start_date IS NULL OR date >= v_start_date)
      AND (v_end_date   IS NULL OR date <= v_end_date)
      AND (NOT p_decisive_only OR is_decisive_game = true)
  ),
  total_matches AS (
    SELECT COUNT(*) AS cnt FROM filtered_matches
  ),
  brawler_slots AS (
    SELECT b1_id AS bid, b1_name AS bname, team1_won AS won FROM filtered_matches WHERE b1_id IS NOT NULL AND b1_id > 0
    UNION ALL
    SELECT b2_id, b2_name, team1_won FROM filtered_matches WHERE b2_id IS NOT NULL AND b2_id > 0
    UNION ALL
    SELECT b3_id, b3_name, team1_won FROM filtered_matches WHERE b3_id IS NOT NULL AND b3_id > 0
    UNION ALL
    SELECT b4_id, b4_name, team2_won FROM filtered_matches WHERE b4_id IS NOT NULL AND b4_id > 0
    UNION ALL
    SELECT b5_id, b5_name, team2_won FROM filtered_matches WHERE b5_id IS NOT NULL AND b5_id > 0
    UNION ALL
    SELECT b6_id, b6_name, team2_won FROM filtered_matches WHERE b6_id IS NOT NULL AND b6_id > 0
  ),
  match_stats AS (
    SELECT
      bid                                         AS brawler_id,
      MAX(bname)                                  AS brawler_name,
      COUNT(*)                                    AS games,
      SUM(CASE WHEN won THEN 1 ELSE 0 END)        AS wins
    FROM brawler_slots
    GROUP BY bid
  ),
  filtered_bans AS MATERIALIZED (
    SELECT
      ban1_team_a, ban2_team_a, ban3_team_a,
      ban1_team_b, ban2_team_b, ban3_team_b
    FROM db2
    WHERE
      (LOWER(p_map_name) = 'all' OR map_name = p_map_name)
      AND (v_start_date IS NULL OR match_date::date >= v_start_date)
      AND (v_end_date   IS NULL OR match_date::date <= v_end_date)
  ),
  total_ban_matches AS (
    SELECT COUNT(*) AS cnt FROM filtered_bans
  ),
  ban_slots AS (
    SELECT UPPER(TRIM(ban1_team_a)) AS bname FROM filtered_bans WHERE ban1_team_a IS NOT NULL AND TRIM(ban1_team_a) <> ''
    UNION ALL
    SELECT UPPER(TRIM(ban2_team_a)) FROM filtered_bans WHERE ban2_team_a IS NOT NULL AND TRIM(ban2_team_a) <> ''
    UNION ALL
    SELECT UPPER(TRIM(ban3_team_a)) FROM filtered_bans WHERE ban3_team_a IS NOT NULL AND TRIM(ban3_team_a) <> ''
    UNION ALL
    SELECT UPPER(TRIM(ban1_team_b)) FROM filtered_bans WHERE ban1_team_b IS NOT NULL AND TRIM(ban1_team_b) <> ''
    UNION ALL
    SELECT UPPER(TRIM(ban2_team_b)) FROM filtered_bans WHERE ban2_team_b IS NOT NULL AND TRIM(ban2_team_b) <> ''
    UNION ALL
    SELECT UPPER(TRIM(ban3_team_b)) FROM filtered_bans WHERE ban3_team_b IS NOT NULL AND TRIM(ban3_team_b) <> ''
  ),
  ban_stats AS (
    SELECT bname AS ban_name, COUNT(*) AS ban_count
    FROM ban_slots
    GROUP BY bname
  )
  SELECT
    ms.brawler_id::integer,
    ms.brawler_name,
    ms.wins,
    ms.games,
    COALESCE(bs.ban_count, 0)           AS bans,
    (SELECT cnt FROM total_matches)     AS total_map_matches,
    (SELECT cnt FROM total_ban_matches) AS total_map_ban_matches
  FROM match_stats ms
  LEFT JOIN ban_stats bs ON UPPER(ms.brawler_name) = bs.ban_name
  ORDER BY ms.games DESC;
END;
$$;

-- SECTION 3 : PERMISSIONS
GRANT EXECUTE ON FUNCTION get_map_brawler_analytics(text, text, integer, date, date, boolean)
  TO anon, authenticated;

-- update v1.1
