import { getMatchesForBrawlers, MatchRow } from "@/lib/analytics/calculations";
import { TeamGameRow, GamePick } from "@/lib/analytics/teamDeepDive";
import { getTeamFromTags } from "@/lib/teams";
import { MatchupStats } from "@/types/brawlers";

export interface BrawlerDeepDiveParams {
  brawlerId: number;
  mapName?: string;
  days?: number;
  startDate?: string;
  endDate?: string;
  region?: string;
  decisiveOnly?: boolean;
}

export async function getBestBansWithBrawler(
  params: BrawlerDeepDiveParams,
  limit = 30,
): Promise<MatchupStats[]> {
  const rows = await getMatchesForBrawlers(
    [params.brawlerId],
    params.mapName,
    params.days,
    "all", // mode
    params.startDate,
    params.endDate,
    params.region,
    params.decisiveOnly,
  );

  const banMap = new Map<
    string,
    { brawlerId: number; brawlerName: string; games: number; wins: number }
  >();

  for (const row of rows) {
    const side = resolveBrawlerSide(row, params.brawlerId);
    if (!side) continue;

    const won =
      side === "team1"
        ? row.result_team1 === "victory"
        : row.result_team2 === "victory";

    const bans = sideBans(row, side);
    const seen = new Set<string>();

    for (const b of bans) {
      if (!b.name) continue;
      const key = b.id ? String(b.id) : b.name.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const existing = banMap.get(key) || {
        brawlerId: b.id || 0,
        brawlerName: b.name.toUpperCase(),
        games: 0,
        wins: 0,
      };

      existing.games++;
      if (won) existing.wins++;
      banMap.set(key, existing);
    }
  }

  const list: MatchupStats[] = Array.from(banMap.values()).map((item) => ({
    brawlerId: item.brawlerId,
    brawlerName: item.brawlerName,
    games: item.games,
    wins: item.wins,
    losses: item.games - item.wins,
    winRate: item.games > 0 ? (item.wins / item.games) * 100 : 0,
    trend: "stable",
    change: 0,
  }));

  list.sort((a, b) => b.games - a.games);
  return list.slice(0, limit);
}

function toIntOrNull(v: string | null | undefined): number | null {
  if (!v) return null;
  const t = v.trim();
  return /^[0-9]+$/.test(t) ? parseInt(t, 10) : null;
}

function resolveBrawlerSide(
  row: MatchRow,
  brawlerId: number,
): "team1" | "team2" | null {
  const t1HasBrawler = [
    row.team1_player1_brawler_id,
    row.team1_player2_brawler_id,
    row.team1_player3_brawler_id,
  ].includes(brawlerId.toString());

  const t2HasBrawler = [
    row.team2_player1_brawler_id,
    row.team2_player2_brawler_id,
    row.team2_player3_brawler_id,
  ].includes(brawlerId.toString());

  if (t1HasBrawler) return "team1";
  if (t2HasBrawler) return "team2";
  return null;
}

function sidePicks(row: MatchRow, side: "team1" | "team2"): GamePick[] {
  const prefix = side;
  const slots = [1, 2, 3].map((n) => ({
    id: toIntOrNull((row as any)[`${prefix}_player${n}_brawler_id`]),
    name: (row as any)[`${prefix}_player${n}_brawler`] as string,
  }));
  return slots.filter((s) => s.id !== null && !!s.name);
}

function sideBans(row: MatchRow, side: "team1" | "team2"): GamePick[] {
  const prefix = side;
  const slots = [1, 2, 3].map((n) => ({
    id: toIntOrNull((row as any)[`${prefix}_player${n}_ban_id`]),
    name: (row as any)[`${prefix}_player${n}_ban`] as string,
  }));
  return slots.filter((s) => s.id !== null || !!s.name);
}

function sideTags(row: MatchRow, side: "team1" | "team2"): string[] {
  const prefix = side;
  return [1, 2, 3]
    .map((n) => (row as any)[`${prefix}_player${n}_tag`] as string)
    .filter(Boolean);
}

export async function getBrawlerGames(
  params: BrawlerDeepDiveParams,
  limit = 30,
): Promise<TeamGameRow[]> {
  const rows = await getMatchesForBrawlers(
    [params.brawlerId],
    params.mapName,
    params.days,
    "all", // mode
    params.startDate,
    params.endDate,
    params.region,
    params.decisiveOnly, // decisiveOnly
  );

  const games: TeamGameRow[] = [];

  for (const row of rows) {
    const side = resolveBrawlerSide(row, params.brawlerId);
    if (!side) continue;
    
    const oppSide = side === "team1" ? "team2" : "team1";

    const won =
      side === "team1"
        ? row.result_team1 === "victory"
        : row.result_team2 === "victory";

    const locTags = sideTags(row, side);
    const oppTags = sideTags(row, oppSide);

    const locName = getTeamFromTags(locTags) || (row as any).team1_name || "UKN";
    const oppName = getTeamFromTags(oppTags) || (row as any).team2_name || "UKN";

    games.push({
      id: row.match_hash || Math.random().toString(),
      date: row.date,
      localName: locName,
      opponentName: oppName,
      ourPicks: sidePicks(row, side),
      oppPicks: sidePicks(row, oppSide),
      ourBans: sideBans(row, side),
      oppBans: sideBans(row, oppSide),
      won,
    });
  }

  // Sort by date descending
  games.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  
  return games.slice(0, limit);
}

// update v1.1
