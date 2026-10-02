import { getMatchesForBrawlers, MatchRow } from "@/lib/analytics/calculations";
import { TeamGameRow, GamePick } from "@/lib/analytics/teamDeepDive";
import { getTeamFromTags } from "@/lib/teams";

export interface BrawlerDeepDiveParams {
  brawlerId: number;
  mapName?: string;
  days?: number;
  startDate?: string;
  endDate?: string;
  region?: string;
  decisiveOnly?: boolean;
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

    const locName = getTeamFromTags(locTags) || "unknown";
    const oppName = getTeamFromTags(oppTags) || "unknown";

    games.push({
      id: row.match_hash || Math.random().toString(),
      date: row.date,
      localName: locName,
      opponentName: oppName,
      ourPicks: sidePicks(row, side),
      oppPicks: sidePicks(row, oppSide),
      won,
    });
  }

  // Sort by date descending
  games.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  
  return games.slice(0, limit);
}

// update v1.1
