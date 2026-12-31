/**
 * mapAnalytics.ts
 *
 * Module optimisé pour les analytics de la page Maps.
 * Remplace l'ancien pattern "fetch 50K rows + agrégation JS" par un unique
 * appel RPC Supabase qui délègue tout le calcul à PostgreSQL.
 *
 * Flow optimisé :
 *   Browser → supabase.rpc('get_map_brawler_analytics', params)
 *           → PostgreSQL: 2 scans indexés + GROUP BY + JOIN
 *           → ~80 lignes retournées (une par brawler actif)
 *
 * Vs ancien flow :
 *   Browser → select(*) db1 × 50 pages → 50K rows en JS
 *           → select(*) db2 × 50 pages → 50K rows en JS
 *           → boucles d'agrégation côté navigateur
 */

import { supabase } from "@/lib/supabaseClient";
import { getAllPlayers } from "@/lib/teams";

let playerRegionMapCache: Map<string, string> | null = null;
function getPlayerRegionMap(): Map<string, string> {
  if (!playerRegionMapCache) {
    playerRegionMapCache = new Map();
    try {
      const players = getAllPlayers();
      players.forEach((p) => {
        if (p.TAG && p.REGION) {
          playerRegionMapCache!.set(
            p.TAG.toUpperCase().replace("#", "").trim(),
            p.REGION.toUpperCase().trim()
          );
        }
      });
    } catch (e) {
      console.error("Error loading player region map:", e);
    }
  }
  return playerRegionMapCache;
}

export function matchBelongsToRegion(match: any, targetRegion?: string): boolean {
  if (!targetRegion || targetRegion.toUpperCase() === "ALL") return true;
  const target = targetRegion.toUpperCase().trim();

  const r1 = (match.average_region_team1 || "").toUpperCase().trim();
  const r2 = (match.average_region_team2 || "").toUpperCase().trim();
  if (r1 === target || r2 === target) return true;

  const playerRegionMap = getPlayerRegionMap();
  const tags = [
    match.team1_player1_tag, match.team1_player2_tag, match.team1_player3_tag,
    match.team2_player1_tag, match.team2_player2_tag, match.team2_player3_tag
  ]
    .filter(Boolean)
    .map((t: string) => t.toUpperCase().replace("#", "").trim());

  for (const tag of tags) {
    if (playerRegionMap.get(tag) === target) return true;
  }

  return false;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Forme brute retournée par la fonction RPC PostgreSQL.
 * Les bigint sont retournés comme number par le driver Supabase JS.
 */
export interface MapBrawlerAnalyticsRow {
  brawler_id: number;
  brawler_name: string;
  wins: number;
  games: number;
  bans: number;
  total_map_matches: number;
  total_map_ban_matches: number;
}

/** Paramètres d'appel à la RPC, miroir exact des paramètres SQL. */
export interface MapAnalyticsParams {
  /** Nom exact de la map, ou 'all' pour toutes les maps */
  mapName: string;
  /** Région : 'ALL' | 'EMEA' | 'NA' | 'SA' | 'APAC' */
  region: string;
  /** Période en jours : 7 | 30 | 0 (0 = toute la période) */
  days: number;
  startDate?: string;
  endDate?: string;
  decisiveOnly?: boolean;
  excludedBrawlers?: number[];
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

export interface MapBrawlerPairStats {
  brawler1_id: number;
  brawler1_name: string;
  brawler2_id: number;
  brawler2_name: string;
  games: number;
  wins: number;
  winRate: number;
}

export interface MapBrawlerBanStats {
  brawlerId: number;
  brawlerName: string;
  bans: number;
  wins: number;
  totalMatchesWithBans: number;
  banRate: number;
  winRate: number;
}

// ---------------------------------------------------------------------------
// In-memory TTL cache + in-flight request deduplication
// ---------------------------------------------------------------------------
const MAP_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes
const MAP_CACHE_MAX_ENTRIES = 50;

const rawMatchesCache = new Map<string, { data: any[]; timestamp: number }>();
const rawMatchesInFlight = new Map<string, Promise<any[]>>();

const rpcAnalyticsCache = new Map<string, { data: MapBrawlerStats[]; timestamp: number }>();
const rpcAnalyticsInFlight = new Map<string, Promise<MapBrawlerStats[]>>();

const rawBansCache = new Map<string, { data: any[]; timestamp: number }>();
const rawBansInFlight = new Map<string, Promise<any[]>>();

function setBoundedCache<T>(map: Map<string, { data: T; timestamp: number }>, key: string, data: T) {
  if (map.size >= MAP_CACHE_MAX_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, { data, timestamp: Date.now() });
}

function buildBaseMapKey(params: MapAnalyticsParams): string {
  return JSON.stringify({
    map: (params.mapName || "all").toLowerCase(),
    days: params.startDate || params.endDate ? null : (Number(params.days) || 0),
    startDate: params.startDate || null,
    endDate: params.endDate || null,
    decisiveOnly: !!params.decisiveOnly,
  });
}

function buildMatchesQuery(params: MapAnalyticsParams) {
  let query = supabase
    .from("DATABS")
    .select("team1_player1_brawler_id, team1_player1_brawler, team1_player2_brawler_id, team1_player2_brawler, team1_player3_brawler_id, team1_player3_brawler, team2_player1_brawler_id, team2_player1_brawler, team2_player2_brawler_id, team2_player2_brawler, team2_player3_brawler_id, team2_player3_brawler, team1_player1_tag, team1_player2_tag, team1_player3_tag, team2_player1_tag, team2_player2_tag, team2_player3_tag, result_team1, date, average_region_team1, average_region_team2, is_decisive_game")
    .in("type", ["scrim", "tournament"])
    .order("date", { ascending: false });

  if (params.mapName && params.mapName.toLowerCase() !== "all") {
    query = query.eq("map", params.mapName);
  }
  
  if (params.decisiveOnly) {
    query = query.eq("is_decisive_game", true);
  }

  if (params.startDate || params.endDate) {
    if (params.startDate) query = query.gte("date", params.startDate);
    if (params.endDate) query = query.lte("date", params.endDate);
  } else {
    const numDays = Number(params.days);
    if (numDays > 0) {
      const d = new Date();
      d.setDate(d.getDate() - numDays);
      query = query.gte("date", d.toISOString().split("T")[0]);
    }
  }

  return query;
}

async function fetchAllMatchesUnfiltered(params: MapAnalyticsParams): Promise<any[]> {
  const key = buildBaseMapKey(params);
  const cached = rawMatchesCache.get(key);
  if (cached && Date.now() - cached.timestamp < MAP_CACHE_TTL_MS) {
    return cached.data;
  }
  const inFlight = rawMatchesInFlight.get(key);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const PAGE_SIZE = 1000;
    const BATCH_SIZE = 3;
    const MAX_PAGES = 5000;
    const allMatches: any[] = [];
    let page = 0;
    let hasMore = true;

    while (hasMore && page < MAX_PAGES) {
      const batchPages: number[] = [];
      for (let i = 0; i < BATCH_SIZE && page + i < MAX_PAGES; i++) {
        batchPages.push(page + i);
      }

      const results = await Promise.all(
        batchPages.map((p) =>
          buildMatchesQuery(params).range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1)
        )
      );

      for (const { data, error } of results) {
        if (error) {
          console.error("[mapAnalytics] error fetching matches batch:", error.message);
          throw error;
        }
        const batch = data || [];
        allMatches.push(...batch);
        if (batch.length < PAGE_SIZE) {
          hasMore = false;
          break;
        }
      }
      page += batchPages.length;
    }

    setBoundedCache(rawMatchesCache, key, allMatches);
    return allMatches;
  })();

  rawMatchesInFlight.set(key, promise);
  try {
    return await promise;
  } finally {
    rawMatchesInFlight.delete(key);
  }
}

async function fetchAllMatches(params: MapAnalyticsParams): Promise<any[]> {
  const allMatches = await fetchAllMatchesUnfiltered(params);
  if (params.region && params.region.toUpperCase() !== "ALL") {
    return allMatches.filter((m) => matchBelongsToRegion(m, params.region));
  }
  return allMatches;
}

export async function getMapBrawlerAnalytics(
  params: MapAnalyticsParams,
): Promise<MapBrawlerStats[]> {
  const numDays = Number(params.days);
  const region = (params.region || "ALL").toUpperCase().trim();

  // Use fast SQL RPC only when querying ALL regions (with 3-min cache + deduplication)
  if (region === "ALL") {
    const rpcKey = JSON.stringify({
      map: (params.mapName || "all").toLowerCase(),
      days: params.startDate || params.endDate ? null : (isNaN(numDays) ? 0 : numDays),
      startDate: params.startDate || null,
      endDate: params.endDate || null,
      decisiveOnly: params.decisiveOnly ?? false,
      excluded: [...(params.excludedBrawlers || [])].sort((a, b) => a - b),
    });

    const cachedRpc = rpcAnalyticsCache.get(rpcKey);
    if (cachedRpc && Date.now() - cachedRpc.timestamp < MAP_CACHE_TTL_MS) {
      return cachedRpc.data;
    }
    const existingRpc = rpcAnalyticsInFlight.get(rpcKey);
    if (existingRpc) return existingRpc;

    const rpcPromise = (async (): Promise<MapBrawlerStats[] | null> => {
      try {
        const { data, error } = await supabase.rpc("get_map_brawler_analytics", {
          p_map_name: params.mapName || "all",
          p_region: "ALL",
          p_days: isNaN(numDays) ? 0 : numDays,
          p_start_date: params.startDate || null,
          p_end_date: params.endDate || null,
          p_decisive_only: params.decisiveOnly ?? false,
          p_excluded_brawlers: params.excludedBrawlers || [],
        });

        if (!error && Array.isArray(data)) {
          const rows = data as MapBrawlerAnalyticsRow[];
          const mapped = rows
            .map((r) => {
              const wins = Number(r.wins);
              const games = Number(r.games);
              const totalMatches = Number(r.total_map_matches || 0);
              const winRate = games > 0 ? (wins / games) * 100 : 0;
              const pickRate = totalMatches > 0 ? (games / totalMatches) * 100 : 0;
              return {
                brawlerId: r.brawler_id,
                brawlerName: r.brawler_name,
                winRate,
                pickRate,
                banRate: 0,
                impactScore: winRate * 0.4 + pickRate * 0.3,
                games,
                wins,
                losses: games - wins,
                bans: Number(r.bans || 0),
                totalMapMatches: totalMatches,
                totalMapBanMatches: Number(r.total_map_ban_matches || 0),
              };
            })
            .sort((a, b) => b.games - a.games);
          setBoundedCache(rpcAnalyticsCache, rpcKey, mapped);
          return mapped;
        }
      } catch (err: any) {
        console.warn("[mapAnalytics] RPC fallback to JS execution:", err?.message);
      }
      return null;
    })();

    const wrappedPromise = rpcPromise.then((res) => res ?? []);
    rpcAnalyticsInFlight.set(rpcKey, wrappedPromise);
    try {
      const rpcResult = await rpcPromise;
      if (rpcResult) return rpcResult;
    } finally {
      rpcAnalyticsInFlight.delete(rpcKey);
    }
  }

  let data: any[] = [];
  try {
    data = await fetchAllMatches(params);
  } catch (error: any) {
    console.error("[mapAnalytics] JS calc error:", error.message);
    throw error;
  }

  const excluded = new Set(params.excludedBrawlers || []);
  const brawlerStatsMap = new Map<number, { name: string, games: number, wins: number }>();
  let totalMapMatches = 0;

  for (const match of (data || [])) {
    const brawlers = [
      parseInt(match.team1_player1_brawler_id), parseInt(match.team1_player2_brawler_id), parseInt(match.team1_player3_brawler_id),
      parseInt(match.team2_player1_brawler_id), parseInt(match.team2_player2_brawler_id), parseInt(match.team2_player3_brawler_id)
    ];
    
    let hasExcluded = false;
    for (const b of brawlers) {
      if (!isNaN(b) && excluded.has(b)) {
        hasExcluded = true;
        break;
      }
    }
    if (hasExcluded) continue;

    totalMapMatches += 1;
    const t1Won = match.result_team1 === 'victory';
    const t2Won = !t1Won;

    const addStat = (bId: any, bName: string, won: boolean) => {
      const id = parseInt(bId);
      if (isNaN(id)) return;
      if (!brawlerStatsMap.has(id)) {
        brawlerStatsMap.set(id, { name: bName, games: 0, wins: 0 });
      }
      const st = brawlerStatsMap.get(id)!;
      st.games += 1;
      if (won) st.wins += 1;
    };

    addStat(match.team1_player1_brawler_id, match.team1_player1_brawler, t1Won);
    addStat(match.team1_player2_brawler_id, match.team1_player2_brawler, t1Won);
    addStat(match.team1_player3_brawler_id, match.team1_player3_brawler, t1Won);
    
    addStat(match.team2_player1_brawler_id, match.team2_player1_brawler, t2Won);
    addStat(match.team2_player2_brawler_id, match.team2_player2_brawler, t2Won);
    addStat(match.team2_player3_brawler_id, match.team2_player3_brawler, t2Won);
  }

  const results = Array.from(brawlerStatsMap.entries()).map(([id, st]) => {
    const winRate = st.games > 0 ? (st.wins / st.games) * 100 : 0;
    const pickRate = totalMapMatches > 0 ? (st.games / totalMapMatches) * 100 : 0;
    return {
      brawlerId: id,
      brawlerName: st.name,
      winRate,
      pickRate,
      banRate: 0,
      impactScore: winRate * 0.4 + pickRate * 0.3,
      games: st.games,
      wins: st.wins,
      losses: st.games - st.wins,
      bans: 0,
      totalMapMatches,
      totalMapBanMatches: 0
    };
  });

  return results.sort((a, b) => b.games - a.games);
}

export async function getMapBrawlerPairs(
  params: MapAnalyticsParams,
  limitNum: number = 30
): Promise<MapBrawlerPairStats[]> {
  let data: any[] = [];
  try {
    data = await fetchAllMatches(params);
  } catch (error: any) {
    console.error("Error fetching raw map matches:", error.message);
    return [];
  }

  const pairsMap = new Map<string, { b1Id: number, b1Name: string, b2Id: number, b2Name: string, wins: number, games: number }>();
  const excluded = new Set(params.excludedBrawlers || []);

  const addPair = (b1: any, b1n: string, b2: any, b2n: string, won: boolean) => {
    if (!b1 || !b2 || b1 === b2) return;
    const id1 = parseInt(b1);
    const id2 = parseInt(b2);
    if (isNaN(id1) || isNaN(id2)) return;
    if (excluded.has(id1) || excluded.has(id2)) return;

    const minId = Math.min(id1, id2);
    const maxId = Math.max(id1, id2);
    const key = `${minId}-${maxId}`;
    
    if (!pairsMap.has(key)) {
      pairsMap.set(key, {
        b1Id: minId,
        b1Name: id1 === minId ? b1n : b2n,
        b2Id: maxId,
        b2Name: id2 === maxId ? b2n : b1n,
        wins: 0,
        games: 0
      });
    }
    const stat = pairsMap.get(key)!;
    stat.games += 1;
    if (won) stat.wins += 1;
  };

  for (const match of (data || [])) {
    const brawlers = [
      parseInt(match.team1_player1_brawler_id), parseInt(match.team1_player2_brawler_id), parseInt(match.team1_player3_brawler_id),
      parseInt(match.team2_player1_brawler_id), parseInt(match.team2_player2_brawler_id), parseInt(match.team2_player3_brawler_id)
    ];
    let hasExcluded = false;
    for (const b of brawlers) {
      if (!isNaN(b) && excluded.has(b)) {
        hasExcluded = true;
        break;
      }
    }
    if (hasExcluded) continue;

    const t1Won = match.result_team1 === 'victory';
    const t2Won = !t1Won;
    
    addPair(match.team1_player1_brawler_id, match.team1_player1_brawler, match.team1_player2_brawler_id, match.team1_player2_brawler, t1Won);
    addPair(match.team1_player1_brawler_id, match.team1_player1_brawler, match.team1_player3_brawler_id, match.team1_player3_brawler, t1Won);
    addPair(match.team1_player2_brawler_id, match.team1_player2_brawler, match.team1_player3_brawler_id, match.team1_player3_brawler, t1Won);

    addPair(match.team2_player1_brawler_id, match.team2_player1_brawler, match.team2_player2_brawler_id, match.team2_player2_brawler, t2Won);
    addPair(match.team2_player1_brawler_id, match.team2_player1_brawler, match.team2_player3_brawler_id, match.team2_player3_brawler, t2Won);
    addPair(match.team2_player2_brawler_id, match.team2_player2_brawler, match.team2_player3_brawler_id, match.team2_player3_brawler, t2Won);
  }

  return Array.from(pairsMap.values())
    .map(p => ({
      brawler1_id: p.b1Id,
      brawler1_name: p.b1Name,
      brawler2_id: p.b2Id,
      brawler2_name: p.b2Name,
      games: p.games,
      wins: p.wins,
      winRate: p.games > 0 ? (p.wins / p.games) * 100 : 0
    }))
    .sort((a, b) => b.games - a.games)
    .slice(0, limitNum);
}

async function fetchRawBanMatches(params: MapAnalyticsParams): Promise<any[]> {
  const key = buildBaseMapKey(params);
  const cached = rawBansCache.get(key);
  if (cached && Date.now() - cached.timestamp < MAP_CACHE_TTL_MS) {
    return cached.data;
  }
  const inFlight = rawBansInFlight.get(key);
  if (inFlight) return inFlight;

  const buildBanQuery = () => {
    let query = supabase
      .from("DATABS")
      .select(
        "team1_player1_ban, team1_player1_ban_id, team1_player2_ban, team1_player2_ban_id, team1_player3_ban, team1_player3_ban_id, team2_player1_ban, team2_player1_ban_id, team2_player2_ban, team2_player2_ban_id, team2_player3_ban, team2_player3_ban_id, date, is_decisive_game, average_region_team1, average_region_team2, team1_player1_tag, team1_player2_tag, team1_player3_tag, team2_player1_tag, team2_player2_tag, team2_player3_tag, result_team1, result_team2"
      )
      .in("type", ["scrim", "tournament"])
      .not("team1_player1_ban", "is", null)
      .order("date", { ascending: false });

    if (params.mapName && params.mapName.toLowerCase() !== "all") {
      query = query.eq("map", params.mapName);
    }
    if (params.decisiveOnly) {
      query = query.eq("is_decisive_game", true);
    }
    if (params.startDate || params.endDate) {
      if (params.startDate) query = query.gte("date", params.startDate);
      if (params.endDate) query = query.lte("date", params.endDate);
    } else {
      const numDays = Number(params.days);
      if (numDays > 0) {
        const d = new Date();
        d.setDate(d.getDate() - numDays);
        query = query.gte("date", d.toISOString().split("T")[0]);
      }
    }
    return query;
  };

  const promise = (async () => {
    const PAGE_SIZE = 1000;
    const MAX_PAGES = 5;
    const BATCH_SIZE = 3;
    const allMatches: any[] = [];
    let page = 0;
    let hasMore = true;

    while (hasMore && page < MAX_PAGES) {
      const batchPages: number[] = [];
      for (let i = 0; i < BATCH_SIZE && page + i < MAX_PAGES; i++) {
        batchPages.push(page + i);
      }

      const results = await Promise.all(
        batchPages.map((p) =>
          buildBanQuery().range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1)
        )
      );

      for (const { data, error } of results) {
        if (error || !data) {
          hasMore = false;
          break;
        }
        allMatches.push(...data);
        if (data.length < PAGE_SIZE) {
          hasMore = false;
          break;
        }
      }
      page += batchPages.length;
    }

    setBoundedCache(rawBansCache, key, allMatches);
    return allMatches;
  })();

  rawBansInFlight.set(key, promise);
  try {
    return await promise;
  } finally {
    rawBansInFlight.delete(key);
  }
}

export async function getMapBrawlerBans(
  params: MapAnalyticsParams,
  limitNum: number = 30
): Promise<MapBrawlerBanStats[]> {
  let allMatches = await fetchRawBanMatches(params);

  // Filter by region if needed
  if (params.region && params.region.toUpperCase() !== "ALL") {
    allMatches = allMatches.filter((m) => matchBelongsToRegion(m, params.region));
  }

  const banMap = new Map<number, { name: string; bans: number; wins: number }>();
  const totalMatchesWithBans = allMatches.length;

  for (const m of allMatches) {
    const t1Won = m.result_team1 === "victory";
    const t2Won = m.result_team2 === "victory";

    const t1Bans = [
      { id: m.team1_player1_ban_id, name: m.team1_player1_ban },
      { id: m.team1_player2_ban_id, name: m.team1_player2_ban },
      { id: m.team1_player3_ban_id, name: m.team1_player3_ban },
    ];
    const t2Bans = [
      { id: m.team2_player1_ban_id, name: m.team2_player1_ban },
      { id: m.team2_player2_ban_id, name: m.team2_player2_ban },
      { id: m.team2_player3_ban_id, name: m.team2_player3_ban },
    ];

    for (const b of t1Bans) {
      if (!b.name || b.name.toLowerCase() === "none" || b.name.toLowerCase() === "unknown") continue;
      const bId = b.id ? parseInt(b.id, 10) : 0;
      if (bId) {
        if (!banMap.has(bId)) {
          banMap.set(bId, { name: b.name, bans: 0, wins: 0 });
        }
        const stat = banMap.get(bId)!;
        stat.bans += 1;
        if (t1Won) stat.wins += 1;
      }
    }

    for (const b of t2Bans) {
      if (!b.name || b.name.toLowerCase() === "none" || b.name.toLowerCase() === "unknown") continue;
      const bId = b.id ? parseInt(b.id, 10) : 0;
      if (bId) {
        if (!banMap.has(bId)) {
          banMap.set(bId, { name: b.name, bans: 0, wins: 0 });
        }
        const stat = banMap.get(bId)!;
        stat.bans += 1;
        if (t2Won) stat.wins += 1;
      }
    }
  }

  return Array.from(banMap.entries())
    .map(([brawlerId, st]) => ({
      brawlerId,
      brawlerName: st.name,
      bans: st.bans,
      wins: st.wins,
      totalMatchesWithBans,
      banRate: totalMatchesWithBans > 0 ? (st.bans / totalMatchesWithBans) * 100 : 0,
      winRate: st.bans > 0 ? (st.wins / st.bans) * 100 : 0,
    }))
    .sort((a, b) => b.bans - a.bans)
    .slice(0, limitNum);
}

// update v1.1
