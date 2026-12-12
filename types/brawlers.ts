

export interface Brawler {
  id: number;
  name: string;
  rarity: string;
  class: string;
  health: number;
  attack: number;
  defense: number;
  utility: number;
}

export interface Map {
  id: number;
  name: string;
  mode: string;
  imageUrl: string;
}

export interface MatchupStats {
  brawlerId: number | string;
  brawlerName: string;
  brawlerIds?: number[];
  brawlerNames?: string[];
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  banRate?: number;
  trend: 'up' | 'down' | 'stable';
  change: number;
}

export interface TimeSeriesData {
  date: string;
  usage: number;
  winRate: number;
  banRate?: number;
}

export interface ModeStats {
  mode: string;
  games: number;
  winRate: number;
  pickRate: number;
}

export interface BrawlerAnalysis {
  selectedBrawler: Brawler;
  selectedMap: Map;
  againstMatchups: MatchupStats[];
  withMatchups: MatchupStats[];
  timeSeries: TimeSeriesData[];
  modeStats: ModeStats[];
  summary: {
    totalGames: number;
    averageWinRate: number;
    bestMode: string;
    worstMatchup: string;
  };
}
// Dans types/brawlers.ts - Ajoutez ces interfaces


export interface EnhancedModeStats {
  mode: string
  games: number
  winRate: number
  pickRate: number
  performance?: string // Ajout de la propriété performance
}

// Dans types/brawlers.ts - Ajoutez/modifiez ces interfaces

// Interface ModeStats existante - ajoutez 'performance'
export interface ModeStats {
  mode: string;
  games: number;
  winRate: number;
  pickRate: number;
  performance?: string; // Ajoutez cette ligne - optionnelle avec ?
}

export interface MapStats {
  mapName: string;
  mode: string;
  games: number;
  winRate: number;
  pickRate: number;
  wins: number;
  losses: number;
  draws: number;
  performance?: string;
}

// Ajoutez à l'interface BrawlerStats
export interface TeamBrawlerStats {
  teamName: string;
  games: number;
  wins: number;
  winRate: number;
}

export interface BrawlerStats {
  overall: {
    totalGames: number;
    wins: number;
    losses: number;
    winRate: number;
    avgDuration: number;
  };
  against: MatchupStats[];
  with: MatchupStats[];
  againstBans: MatchupStats[];
  withBans: MatchupStats[];
  timeSeries: TimeSeriesData[];
  modeStats: ModeStats[];
  mapStats?: MapStats[];
  teamStats?: TeamBrawlerStats[];
  lastUpdated: string;
  totalMatchesAnalyzed?: number; // Optionnel pour debug
  globalStats?: {
    pickRate: number;
    banRate: number;
    totalGames: number;
  };
}

export interface MapBrawlerStats {
  brawlerId: number;
  brawlerName: string;
  winRate: number;
  pickRate: number;
  banRate: number;
  impactScore: number;
  games: number;
  wins: number;
  losses: number;
  bans: number;
  totalMapMatches: number;
  totalMapBanMatches: number;
}

// update v1.1
