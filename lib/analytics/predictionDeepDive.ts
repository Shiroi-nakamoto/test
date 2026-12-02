import {
  TeamDeepDiveParams,
  fetchRawTeamRows,
  resolveOurSide,
  sidePicks,
  sideBans,
  sideTags,
  normTag,
  RawRow,
  TeamGameRow,
  GamePick
} from './teamDeepDive';
import { getTeamFromTags } from '@/lib/teams';
import { MatchupStats } from '@/types/brawlers';

export interface PredictionMatchupStats {
  brawlerStats: MatchupStats[];
  games: TeamGameRow[];
  totalGames: number;
}

export async function getPredictionMatchups(
  params: TeamDeepDiveParams,
  brawlerId: number,
  mode: 'with' | 'against',
  limit = 30
): Promise<PredictionMatchupStats> {
  const tags = params.playerTags.map(normTag).filter(Boolean);
  const rows = await fetchRawTeamRows(params);

  const brawlerMap = new Map<number, { brawlerId: number; brawlerName: string; games: number; wins: number }>();
  const filteredGames: TeamGameRow[] = [];

  for (const row of rows) {
    const side = resolveOurSide(row, tags);
    if (!side) continue;

    const oppSide = side === "team1" ? "team2" : "team1";

    const ourPicks = sidePicks(row, side);
    const oppPicks = sidePicks(row, oppSide);

    const hasBrawlerWith = ourPicks.some(p => p.id == brawlerId);
    const hasBrawlerAgainst = oppPicks.some(p => p.id == brawlerId);

    let includeRow = false;

    if (mode === 'with' && hasBrawlerWith) {
      includeRow = true;
    } else if (mode === 'against' && hasBrawlerAgainst) {
      includeRow = true;
    }

    if (!includeRow) continue;

    const won =
      side === "team1"
        ? row.result_team1 === "victory"
        : row.result_team2 === "victory";

    // Count picks in our team (excluding the target brawler if it's 'with')
    for (const p of ourPicks) {
      if (p.id == null) continue;
      if (mode === 'with' && p.id == brawlerId) continue; // Don't count the selected brawler itself in "with" mode

      const existing = brawlerMap.get(p.id);
      if (existing) {
        existing.games += 1;
        if (won) existing.wins += 1;
      } else {
        brawlerMap.set(p.id, {
          brawlerId: p.id,
          brawlerName: p.name,
          games: 1,
          wins: won ? 1 : 0
        });
      }
    }

    // Format game for FullSetsTable
    const dateStr = row.date;
    const opponentTags = sideTags(row, oppSide);
    const oppName =
      getTeamFromTags(opponentTags) ||
      (side === "team1" ? row.team2_name : row.team1_name) ||
      opponentTags.join("/") ||
      "UKN";

    filteredGames.push({
      id: `${dateStr}-${Math.random().toString(36).substring(2, 9)}`,
      date: dateStr,
      opponentName: oppName,
      ourPicks,
      oppPicks,
      ourBans: sideBans(row, side),
      oppBans: sideBans(row, oppSide),
      won,
    });
  }

  const brawlerStats: MatchupStats[] = Array.from(brawlerMap.values())
    .map(s => ({
      ...s,
      losses: s.games - s.wins,
      winRate: s.games > 0 ? (s.wins / s.games) * 100 : 0,
      trend: "stable" as const,
      change: 0
    }))
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate)
    .slice(0, limit);

  return {
    brawlerStats,
    games: filteredGames,
    totalGames: filteredGames.length
  };
}

// update v1.1
