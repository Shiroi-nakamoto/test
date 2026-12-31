// lib/analytics/teamDeepDive.ts
//
// Datos que la RPC `get_team_analytics` NO calcula (solo hace x1 por brawler):
//  - Parejas de brawlers más usadas por el equipo ("Best Pairs")
//  - Partidas individuales con el rival identificado por sus tags ("Full Sets")
//
// Se calculan aquí en cliente a partir de las filas "crudas" de `db1`, con el
// mismo filtrado (tags del equipo, mapa, rango de fechas, región, decisiveOnly)
// que ya usa `calculateTeamStats`.

import { supabase } from "@/lib/supabaseClient";
import { getTeamFromTags } from "@/lib/teams";
import type { MatchupStats } from "@/types/brawlers";

export interface TeamDeepDiveParams {
  playerTags: string[];
  mapName?: string; // "all" o nombre exacto del mapa
  days?: number;
  startDate?: string;
  endDate?: string;
  region?: string;
  decisiveOnly?: boolean;
}

export interface PairStat {
  key: string; // "idA-idB"
  brawlerIds: number[];
  brawlerNames: string[];
  games: number;
  wins: number;
  losses: number;
  winRate: number;
  trend: "up" | "down" | "stable";
  change: number;
}

export interface GamePick {
  id: number | null;
  name: string;
}

export interface TeamGameRow {
  id: string;
  date: string;
  localName?: string;
  opponentName: string;
  ourPicks: GamePick[];
  oppPicks: GamePick[];
  ourBans?: GamePick[];
  oppBans?: GamePick[];
  won: boolean;
}

export interface RawRow {
  date: string;
  map: string;
  type: string;
  is_decisive_game?: boolean | null;
  average_region_team1?: string | null;
  average_region_team2?: string | null;
  team1_name?: string | null;
  team2_name?: string | null;
  result_team1: string;
  result_team2: string;
  team1_player1_tag: string;
  team1_player2_tag: string;
  team1_player3_tag: string;
  team2_player1_tag: string;
  team2_player2_tag: string;
  team2_player3_tag: string;
  team1_player1_brawler_id: string;
  team1_player1_brawler: string;
  team1_player2_brawler_id: string;
  team1_player2_brawler: string;
  team1_player3_brawler_id: string;
  team1_player3_brawler: string;
  team2_player1_brawler_id: string;
  team2_player1_brawler: string;
  team2_player2_brawler_id: string;
  team2_player2_brawler: string;
  team2_player3_brawler_id: string;
  team2_player3_brawler: string;
  team1_player1_ban_id?: string | null;
  team1_player1_ban?: string | null;
  team1_player2_ban_id?: string | null;
  team1_player2_ban?: string | null;
  team1_player3_ban_id?: string | null;
  team1_player3_ban?: string | null;
  team2_player1_ban_id?: string | null;
  team2_player1_ban?: string | null;
  team2_player2_ban_id?: string | null;
  team2_player2_ban?: string | null;
  team2_player3_ban_id?: string | null;
  team2_player3_ban?: string | null;
}

const TEAM_ROW_COLUMNS = [
  "date",
  "map",
  "type",
  "is_decisive_game",
  "average_region_team1",
  "average_region_team2",
  "team1_name",
  "team2_name",
  "result_team1",
  "result_team2",
  "team1_player1_tag",
  "team1_player2_tag",
  "team1_player3_tag",
  "team2_player1_tag",
  "team2_player2_tag",
  "team2_player3_tag",
  "team1_player1_brawler_id",
  "team1_player1_brawler",
  "team1_player2_brawler_id",
  "team1_player2_brawler",
  "team1_player3_brawler_id",
  "team1_player3_brawler",
  "team2_player1_brawler_id",
  "team2_player1_brawler",
  "team2_player2_brawler_id",
  "team2_player2_brawler",
  "team2_player3_brawler_id",
  "team2_player3_brawler",
  "team1_player1_ban_id",
  "team1_player1_ban",
  "team1_player2_ban_id",
  "team1_player2_ban",
  "team1_player3_ban_id",
  "team1_player3_ban",
  "team2_player1_ban_id",
  "team2_player1_ban",
  "team2_player2_ban_id",
  "team2_player2_ban",
  "team2_player3_ban_id",
  "team2_player3_ban",
].join(",");

const PAGE_SIZE = 1000;
const MAX_PAGES = 5000;
const TEAM_CACHE_TTL_MS = 3 * 60 * 1000;
const TEAM_CACHE_MAX_ENTRIES = 60;

const teamRowsCache = new Map<string, { data: RawRow[]; timestamp: number }>();
const teamRowsInFlight = new Map<string, Promise<RawRow[]>>();

function buildTeamCacheKey(
  tags: string[],
  params: TeamDeepDiveParams,
  decisiveOverride?: boolean,
): string {
  return JSON.stringify({
    tags: [...tags].sort(),
    map: (params.mapName || "all").toLowerCase(),
    days: params.startDate || params.endDate ? null : (params.days ?? 0),
    startDate: params.startDate || null,
    endDate: params.endDate || null,
    decisiveOnly: decisiveOverride ?? !!params.decisiveOnly,
  });
}

function setTeamCache(key: string, data: RawRow[]) {
  if (teamRowsCache.size >= TEAM_CACHE_MAX_ENTRIES) {
    const oldestKey = teamRowsCache.keys().next().value;
    if (oldestKey !== undefined) teamRowsCache.delete(oldestKey);
  }
  teamRowsCache.set(key, { data, timestamp: Date.now() });
}

export function normTag(tag: string): string {
  return tag.toUpperCase().replace("#", "").trim();
}

export function toIntOrNull(v: string | null | undefined): number | null {
  if (!v) return null;
  const t = v.trim();
  return /^[0-9]+$/.test(t) ? parseInt(t, 10) : null;
}

/**
 * Trae las filas crudas de db1 que contienen a alguno de los tags del equipo.
 * Es un "superset": después filtramos por el umbral real (>=66% de tags)
 * igual que hace la función SQL `get_team_analytics`.
 * Incluye caché en memoria (3 min) y deduplicación de peticiones concurrentes.
 */
export async function fetchRawTeamRows(
  params: TeamDeepDiveParams,
): Promise<RawRow[]> {
  const tags = Array.from(new Set(params.playerTags.map(normTag).filter(Boolean)));
  if (tags.length === 0) return [];

  const cacheKey = buildTeamCacheKey(tags, params);
  const now = Date.now();

  const cached = teamRowsCache.get(cacheKey);
  if (cached && now - cached.timestamp < TEAM_CACHE_TTL_MS) {
    return cached.data;
  }

  // Si pedimos decisiveOnly=true y ya tenemos en caché (o en vuelo) el superset decisiveOnly=false,
  // podemos filtrar en memoria sin hacer otra descarga a Supabase.
  if (params.decisiveOnly) {
    const supersetKey = buildTeamCacheKey(tags, params, false);
    const cachedSuperset = teamRowsCache.get(supersetKey);
    if (cachedSuperset && now - cachedSuperset.timestamp < TEAM_CACHE_TTL_MS) {
      const filtered = cachedSuperset.data.filter((r) => r.is_decisive_game === true);
      setTeamCache(cacheKey, filtered);
      return filtered;
    }
    const supersetInFlight = teamRowsInFlight.get(supersetKey);
    if (supersetInFlight) {
      const rows = await supersetInFlight;
      const filtered = rows.filter((r) => r.is_decisive_game === true);
      setTeamCache(cacheKey, filtered);
      return filtered;
    }
  }

  const existingPromise = teamRowsInFlight.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const fetchPromise = (async (): Promise<RawRow[]> => {
    const tagColumns = [
      "team1_player1_tag",
      "team1_player2_tag",
      "team1_player3_tag",
      "team2_player1_tag",
      "team2_player2_tag",
      "team2_player3_tag",
    ];

    const orConditions = tagColumns
      .flatMap((col) => tags.map((tag) => `${col}.eq.${tag}`))
      .join(",");

    const all: RawRow[] = [];
    let page = 0;
    let hasMore = true;

    while (hasMore && page < MAX_PAGES) {
      let query = supabase
        .from("DATABS")
        .select(TEAM_ROW_COLUMNS)
        .or(orConditions)
        .in("type", ["scrim", "tournament"])
        .order("date", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (params.startDate || params.endDate) {
        if (params.startDate) query = query.gte("date", params.startDate);
        if (params.endDate) query = query.lte("date", params.endDate);
        else query = query.lte("date", new Date().toISOString().split("T")[0]);
      } else if (typeof params.days === "number" && params.days > 0) {
        const threshold = new Date();
        threshold.setDate(threshold.getDate() - params.days);
        query = query.gte("date", threshold.toISOString().split("T")[0]);
      }

      if (params.mapName && params.mapName.toLowerCase() !== "all") {
        query = query.eq("map", params.mapName);
      }

      if (params.decisiveOnly) query = query.eq("is_decisive_game", true);

      const { data, error } = await query;
      if (error) {
        console.error("fetchRawTeamRows error:", error);
        break;
      }

      const batch = (data || []) as unknown as RawRow[];
      all.push(...batch);
      hasMore = batch.length === PAGE_SIZE;
      page++;
    }

    setTeamCache(cacheKey, all);
    return all;
  })();

  teamRowsInFlight.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    teamRowsInFlight.delete(cacheKey);
  }
}

/** Determina qué lado (team1/team2) es "nuestro equipo" para una fila. */
export function resolveOurSide(
  row: RawRow,
  tags: string[],
): "team1" | "team2" | null {
  const threshold = Math.min(2, tags.length);

  const t1Count = [
    row.team1_player1_tag,
    row.team1_player2_tag,
    row.team1_player3_tag,
  ].filter((t) => t && tags.includes(normTag(t))).length;

  const t2Count = [
    row.team2_player1_tag,
    row.team2_player2_tag,
    row.team2_player3_tag,
  ].filter((t) => t && tags.includes(normTag(t))).length;

  if (t1Count >= threshold && t1Count >= t2Count) return "team1";
  if (t2Count >= threshold) return "team2";
  return null;
}

export function sidePicks(row: RawRow, side: "team1" | "team2"): GamePick[] {
  const prefix = side;
  const slots = [1, 2, 3].map((n) => ({
    id: toIntOrNull((row as any)[`${prefix}_player${n}_brawler_id`]),
    name: (row as any)[`${prefix}_player${n}_brawler`] as string,
  }));
  return slots.filter((s) => s.id !== null && !!s.name);
}

export function sideBans(row: RawRow, side: "team1" | "team2"): GamePick[] {
  const prefix = side;
  const slots = [1, 2, 3].map((n) => ({
    id: toIntOrNull((row as any)[`${prefix}_player${n}_ban_id`]),
    name: (row as any)[`${prefix}_player${n}_ban`] as string,
  }));
  return slots.filter((s) => s.id !== null || !!s.name);
}

export function sideTags(row: RawRow, side: "team1" | "team2"): string[] {
  const prefix = side;
  return [1, 2, 3]
    .map((n) => (row as any)[`${prefix}_player${n}_tag`] as string)
    .filter(Boolean);
}

/* -------------------- BEST PAIRS -------------------- */

export async function getTeamBrawlerPairs(
  params: TeamDeepDiveParams,
  limit = 30,
): Promise<PairStat[]> {
  const tags = params.playerTags.map(normTag).filter(Boolean);
  const rows = await fetchRawTeamRows(params);

  const map = new Map<string, PairStat>();

  for (const row of rows) {
    const side = resolveOurSide(row, tags);
    if (!side) continue;

    const won =
      side === "team1"
        ? row.result_team1 === "victory"
        : row.result_team2 === "victory";

    const picks = sidePicks(row, side);
    if (picks.length < 2) continue;

    for (let i = 0; i < picks.length; i++) {
      for (let j = i + 1; j < picks.length; j++) {
        const a = picks[i];
        const b = picks[j];
        if (a.id === null || b.id === null) continue;
        const [lowId, lowName, highId, highName] =
          a.id <= b.id
            ? [a.id, a.name, b.id, b.name]
            : [b.id, b.name, a.id, a.name];
        const key = `${lowId}-${highId}`;

        const existing = map.get(key);
        if (existing) {
          existing.games += 1;
          if (won) existing.wins += 1;
        } else {
          map.set(key, {
            key,
            brawlerIds: [lowId, highId],
            brawlerNames: [lowName, highName],
            games: 1,
            wins: won ? 1 : 0,
            losses: 0,
            winRate: 0,
            trend: "stable",
            change: 0,
          });
        }
      }
    }
  }

  const result = Array.from(map.values()).map((p) => {
    const winRate = p.games > 0 ? (p.wins / p.games) * 100 : 0;
    return {
      ...p,
      losses: p.games - p.wins,
      winRate: Math.round(winRate * 100) / 100,
      trend: (winRate > 55 ? "up" : winRate < 45 ? "down" : "stable") as
        | "up"
        | "down"
        | "stable",
    };
  });

  result.sort((a, b) => b.games - a.games);
  return result.slice(0, limit);
}

/* -------------------- TEAM BANS (local team's bans) -------------------- */

export async function getTeamDeepDiveBans(
  params: TeamDeepDiveParams,
  limit = 30,
): Promise<MatchupStats[]> {
  const tags = params.playerTags.map(normTag).filter(Boolean);
  const rows = await fetchRawTeamRows(params);

  const banMap = new Map<string, { brawlerId: number; brawlerName: string; games: number; wins: number }>();
  let matchesWithBans = 0;

  for (const row of rows) {
    const side = resolveOurSide(row, tags);
    if (!side) continue;

    const won =
      side === "team1"
        ? row.result_team1 === "victory"
        : row.result_team2 === "victory";

    // Bans del equipo local (nuestro equipo)
    const bans = sideBans(row, side);
    const validBans = bans.filter((b) => b.name && b.name.toLowerCase() !== "none" && b.name.toLowerCase() !== "unknown");
    if (validBans.length > 0) matchesWithBans++;

    const seen = new Set<string>();
    for (const b of validBans) {
      const key = b.id ? String(b.id) : b.name.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const existing = banMap.get(key) || {
        brawlerId: b.id || 0,
        brawlerName: b.name.toUpperCase(),
        games: 0,
        wins: 0,
      };
      existing.games += 1;
      if (won) existing.wins += 1;
      banMap.set(key, existing);
    }
  }

  const result: MatchupStats[] = Array.from(banMap.values()).map((item) => ({
    brawlerId: item.brawlerId,
    brawlerName: item.brawlerName,
    games: item.games,
    wins: item.wins,
    losses: item.games - item.wins,
    winRate: item.games > 0 ? (item.wins / item.games) * 100 : 0,
    banRate: matchesWithBans > 0 ? (item.games / matchesWithBans) * 100 : 0,
    trend: "stable",
    change: 0,
  }));

  result.sort((a, b) => b.games - a.games);
  return result.slice(0, limit);
}

/* -------------------- PARTIDAS (rival identificado por tags) -------------------- */

export async function getTeamGames(
  params: TeamDeepDiveParams,
  limit = 30,
): Promise<TeamGameRow[]> {
  const tags = params.playerTags.map(normTag).filter(Boolean);
  const rows = await fetchRawTeamRows(params);

  const games: TeamGameRow[] = [];

  for (const row of rows) {
    const side = resolveOurSide(row, tags);
    if (!side) continue;
    const oppSide = side === "team1" ? "team2" : "team1";

    const won =
      side === "team1"
        ? row.result_team1 === "victory"
        : row.result_team2 === "victory";

    // Rival identificado por asociación de sus tags a un equipo registrado.
    // Si no se reconoce el equipo, caemos al nombre guardado en la fila o a los tags.
    const opponentTags = sideTags(row, oppSide);
    const opponentName =
      getTeamFromTags(opponentTags) ||
      (side === "team1" ? row.team2_name : row.team1_name) ||
      opponentTags.join("/") ||
      "UKN";

    games.push({
      id: `${row.date}-${opponentName}-${games.length}`,
      date: row.date,
      opponentName,
      ourPicks: sidePicks(row, side),
      oppPicks: sidePicks(row, oppSide),
      ourBans: sideBans(row, side),
      oppBans: sideBans(row, oppSide),
      won,
    });
  }

  games.sort((a, b) => (a.date < b.date ? 1 : -1));
  return games.slice(0, limit);
}

// update v1.1
