-- 1. Créer la table des matchs
CREATE TABLE IF NOT EXISTS matches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  match_id TEXT UNIQUE NOT NULL,
  region TEXT NOT NULL,
  mode TEXT NOT NULL,
  map TEXT NOT NULL,
  duration INTEGER NOT NULL,
  date TIMESTAMP WITH TIME ZONE NOT NULL,
  player_count INTEGER NOT NULL,
  
  -- Index pour les requêtes fréquentes
  CONSTRAINT matches_match_id_key UNIQUE(match_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_date ON matches(date);
CREATE INDEX IF NOT EXISTS idx_matches_mode ON matches(mode);
CREATE INDEX IF NOT EXISTS idx_matches_map ON matches(map);
CREATE INDEX IF NOT EXISTS idx_matches_region ON matches(region);

-- 2. Créer la table des joueurs
CREATE TABLE IF NOT EXISTS players (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id TEXT REFERENCES matches(match_id) ON DELETE CASCADE,
  brawler_id INTEGER NOT NULL,
  brawler_name TEXT NOT NULL,
  player_tag TEXT NOT NULL,
  team INTEGER NOT NULL,
  is_winner BOOLEAN NOT NULL,
  trophies INTEGER NOT NULL,
  power_level INTEGER NOT NULL,
  star_powers INTEGER[] DEFAULT '{}',
  gadgets INTEGER[] DEFAULT '{}',
  kills INTEGER NOT NULL,
  deaths INTEGER NOT NULL,
  damage INTEGER NOT NULL,
  healing INTEGER NOT NULL,
  
  -- Index pour les jointures
  CONSTRAINT players_match_id_brawler_id_key UNIQUE(match_id, brawler_id)
);

CREATE INDEX IF NOT EXISTS idx_players_brawler_id ON players(brawler_id);
CREATE INDEX IF NOT EXISTS idx_players_match_id ON players(match_id);
CREATE INDEX IF NOT EXISTS idx_players_is_winner ON players(is_winner);

-- 3. Créer la table des brawlers
CREATE TABLE IF NOT EXISTS brawlers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  rarity TEXT NOT NULL,
  class TEXT NOT NULL,
  health INTEGER NOT NULL,
  attack INTEGER NOT NULL,
  defense INTEGER NOT NULL,
  utility INTEGER NOT NULL,
  added_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  
  CONSTRAINT brawlers_name_key UNIQUE(name)
);

-- 4. Fonction pour calculer les statistiques rapides
CREATE OR REPLACE FUNCTION get_brawler_stats(
  brawler_id_param INTEGER,
  days_param INTEGER DEFAULT 30
)
RETURNS TABLE(
  total_games BIGINT,
  wins BIGINT,
  win_rate NUMERIC,
  avg_trophies NUMERIC,
  avg_kills NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as total_games,
    SUM(CASE WHEN p.is_winner THEN 1 ELSE 0 END) as wins,
    ROUND(
      (SUM(CASE WHEN p.is_winner THEN 1.0 ELSE 0.0 END) / COUNT(*) * 100)::NUMERIC, 
      2
    ) as win_rate,
    ROUND(AVG(p.trophies)::NUMERIC, 1) as avg_trophies,
    ROUND(AVG(p.kills)::NUMERIC, 2) as avg_kills
  FROM players p
  JOIN matches m ON p.match_id = m.match_id
  WHERE p.brawler_id = brawler_id_param
    AND m.date >= NOW() - (days_param || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;

-- 5. Vue pour les stats agrégées
CREATE OR REPLACE VIEW brawler_aggregates AS
SELECT 
  p.brawler_id,
  b.name as brawler_name,
  COUNT(*) as total_games,
  SUM(CASE WHEN p.is_winner THEN 1 ELSE 0 END) as total_wins,
  ROUND(
    (SUM(CASE WHEN p.is_winner THEN 1.0 ELSE 0.0 END) / COUNT(*) * 100)::NUMERIC, 
    2
  ) as win_rate,
  AVG(p.trophies) as avg_trophies,
  AVG(p.kills) as avg_kills,
  AVG(p.damage) as avg_damage,
  MAX(m.date) as last_seen
FROM players p
JOIN matches m ON p.match_id = m.match_id
JOIN brawlers b ON p.brawler_id = b.id
WHERE m.date >= NOW() - INTERVAL '30 days'
GROUP BY p.brawler_id, b.name
HAVING COUNT(*) >= 100 -- Au moins 100 parties pour être statistiquement significatif
ORDER BY win_rate DESC;

-- update v1.1
