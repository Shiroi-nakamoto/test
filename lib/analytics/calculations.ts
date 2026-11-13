// lib/calculations.ts
import { supabase } from "@/lib/supabaseClient";
import type {
  Brawler,
  Map as MapType,
  MatchupStats,
  TimeSeriesData,
  ModeStats,
  MapStats,
  TeamBrawlerStats,
  MapBrawlerStats,
  BrawlerStats as BaseBrawlerStats,
} from "@/types/brawlers";
import { getAllBrawlers } from "@/lib/brawlers";
import { getTeamFromTags } from "@/lib/teams";
import { matchBelongsToRegion } from "@/lib/analytics/mapAnalytics";
import activeMaps from "@/data/active_maps.json";

/**
 * NOTE:
 * - Nous étendons localement le type BrawlerStats retourné pour inclure `totalMatchesAnalyzed`.
 * - Si tu veux l'ajouter directement dans ton fichier de types, tu peux ; ici je l'exprime comme intersection.
 */

export type BrawlerStats = BaseBrawlerStats & {
  totalMatchesAnalyzed?: number;
  globalStats?: {
    pickRate: number;
    banRate: number;
    totalGames: number;
  };
};

interface AnalysisParams {
  brawlerId?: number; // kept for backward compatibility
  brawlerIds?: number[];
  mapName?: string;
  days?: number;
  startDate?: string;
  endDate?: string;
  mode?: string;
  region?: string;
  matchupSize?: number;
  withSize?: number;
  banSize?: number;
  brawlerNames?: string[];
  decisiveOnly?: boolean;
}

interface TeamAnalysisParams {
  playerTags: string[];
  teamName: string;
  mapName?: string;
  days?: number;
  startDate?: string;
  endDate?: string;
  mode?: string;
  region?: string;
  matchupSize?: number;
  withSize?: number;
  banSize?: number;
  decisiveOnly?: boolean;
}

// Représentation d'une ligne de match telle qu'elle sort de Supabase
export interface MatchRow {
  match_hash: string;
  date: string;
  map: string;
  map_id: string;
  mode: string;
  type: string;
  duration: string;
  region?: string; // NEW column
  average_region_team1?: string;
  average_region_team2?: string;
  team1_name?: string | null;
  team2_name?: string | null;
  result_team1: string;
  result_team2: string;
  is_decisive?: boolean | null;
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
  team1_player1_ban?: string | null;
  team1_player1_ban_id?: string | null;
  team1_player2_ban?: string | null;
  team1_player2_ban_id?: string | null;
  team1_player3_ban?: string | null;
  team1_player3_ban_id?: string | null;
  team2_player1_ban?: string | null;
  team2_player1_ban_id?: string | null;
  team2_player2_ban?: string | null;
  team2_player2_ban_id?: string | null;
  team2_player3_ban?: string | null;
  team2_player3_ban_id?: string | null;
}

/* -------------------- CACHE -------------------- */
// Cache simple en mémoire avec invalidation TTL
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 2 * 60 * 1000; // 2 minutes

/* -------------------- RETRY HELPER -------------------- */
async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  delay = 1000,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (retries <= 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, delay));
    return withRetry(fn, retries - 1, delay * 2);
  }
}

/* -------------------- PUBLIC API -------------------- */

// New Interface for Home Stats
export interface GlobalHomeStats {
  totalMatches: number;
  totalTeams: number;
  totalBrawlers: number;
  regions: Array<{ name: string; count: number }>;
}

export interface TeamRanking {
  rank: number;
  name: string;
  region: string;
  record: string;
  winRate: string;
}

export async function getTopTeamsGlobal(): Promise<TeamRanking[]> {
  const cacheKey = "global-top-teams-v2";
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 15 * 60 * 1000) {
    // 15 min cache
    return cached.data as TeamRanking[];
  }

  try {
    // Fetch last 5000 matches to analyze recent performance
    const { data: matches, error } = await supabase
      .from("DATABS")
      .select(
        "result_team1, result_team2, team1_name, team2_name, average_region_team1, average_region_team2",
      )
      .order("date", { ascending: false })
      .limit(5000);

    if (error) throw error;
    if (!matches) return [];

    const teamStats = new Map<
      string,
      { wins: number; total: number; region: string }
    >();

    // Helper to identify team
    // const { getTeamFromTags } = await import('@/lib/teams') // Using static import now

    matches.forEach((match: any) => {
      const team1Name = match.team1_name;
      const team2Name = match.team2_name;

      // Only count if we have a team name
      if (team1Name && team1Name !== "//" && team1Name !== "Unknown") {
        const current = teamStats.get(team1Name) || {
          wins: 0,
          total: 0,
          region: (match.average_region_team1 || "Global").toUpperCase(),
        };
        current.total += 1;
        if (match.result_team1 === "victory") current.wins += 1;
        teamStats.set(team1Name, current);
      }

      if (team2Name && team2Name !== "//" && team2Name !== "Unknown") {
        const current = teamStats.get(team2Name) || {
          wins: 0,
          total: 0,
          region: (match.average_region_team2 || "Global").toUpperCase(),
        };
        current.total += 1;
        if (match.result_team2 === "victory") current.wins += 1;
        teamStats.set(team2Name, current);
      }
    });

    const rankings: TeamRanking[] = [];
    teamStats.forEach((stats, name) => {
      if (stats.total >= 1) {
        // Lowered threshold to 1 for initial data visibility
        const winRateVal = (stats.wins / stats.total) * 100;
        rankings.push({
          rank: 0, // Assigned after sort
          name: name,
          region: stats.region || "Global",
          record: `${stats.wins}-${stats.total - stats.wins}`,
          winRate: winRateVal.toFixed(1) + "%",
        });
      }
    });

    // Sort by WinRate DESC
    rankings.sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate));

    // Assign ranks and slice top 10
    const top10 = rankings.slice(0, 10).map((r, i) => ({ ...r, rank: i + 1 }));

    cache.set(cacheKey, { data: top10, timestamp: Date.now() });
    return top10;
  } catch (error) {
    console.error("Error calculating top teams:", error);
    return [];
  }
}

export async function getGlobalHomeStats(): Promise<GlobalHomeStats> {
  const cacheKey = "global-home-stats";
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
    // 10 min cache for home stats
    return cached.data as GlobalHomeStats;
  }

  try {
    // 1. Total Matches
    const { count: totalMatches, error: matchError } = await supabase
      .from("DATABS")
      .select("*", { count: "exact", head: true });
    // Removing type filter for now to ensure we get ANY matches, or making it broader if needed.
    // .in('type', ['scrim', 'tournament', 'Scrim', 'Tournament'])
    // If we remove it, we count everything. The user said 'db1' contains matches.
    // Let's comment it out to debug "0 matches" issue. If it returns data, then 'type' was the issue.

    if (matchError) throw matchError;

    // 2. Teams (Estimated from lib or DB)
    // Actually we can get distinct teams from DB1 but it's expensive.
    // Let's use the count of 'scrim' matches as a proxy for activity,
    // or just fetch unique team names if feasible.
    // For performance, let's stick to a robust estimate or count distinct team_names.
    // Better: use hardcoded active teams count for now or fetch from a 'teams' table if it existed.
    // As per user request "real stats", let's try a distinct count on a small subset or just use totalMatches.
    // Actually, let's use the static list length from lib/teams if available, or just say 16+ as placeholder if query is too heavy.
    // The user wants REAL stats.
    // Let's count distinct team names from the last 1000 matches to get "Active Teams".
    const { data: recentMatches } = await supabase
      .from("DATABS")
      .select("team1_player1_tag") // Just pick one column to minimize data
      .limit(500)
      .order("date", { ascending: false });
    // This is not a good way to count teams.
    // Let's count MATCHES per region instead which is requested.

    // 3. Regions Breakdown
    // We need counts for NA, EU, LATAM, APAC (EA+SEA)
    // We can run parallel count queries.
    const [emea, na, sa, apac] = await Promise.all([
      getTotalMatchCount(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        "EMEA",
      ),
      getTotalMatchCount(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        "NA",
      ),
      getTotalMatchCount(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        "SA",
      ),
      getTotalMatchCount(
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        "APAC",
      ),
    ]);

    const regions = [
      { name: "EMEA", count: emea },
      { name: "NA", count: na },
      { name: "SA", count: sa },
      { name: "APAC", count: apac },
    ];

    const result = {
      totalMatches: totalMatches || 0,
      totalTeams: 16, // Keeping this static or approximate for now as we don't have a teams table in DB
      totalBrawlers: getAllBrawlers().length,
      regions,
    };

    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (error) {
    console.error("Error fetching global home stats:", error);
    return {
      totalMatches: 0,
      totalTeams: 0,
      totalBrawlers: 0,
      regions: [],
    };
  }
}

export async function calculateBrawlerStats(
  params: AnalysisParams,
): Promise<BrawlerStats> {
  const ids = params.brawlerIds || (params.brawlerId ? [params.brawlerId] : []);
  if (ids.length === 0) return getEmptyResult();

  const { mapName, days, startDate, endDate, mode, region } = params;
  const idKey = ids.sort().join(",");
  const cacheKey = `${idKey}-${mapName}-${days || "all"}-${startDate || "nostart"}-${endDate || "noend"}-${mode || "all"}-${region || "all"}-${params.matchupSize || 1}-${params.withSize || 1}-${params.banSize || 1}-decisive:${params.decisiveOnly || false}`;

  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data as BrawlerStats;
  }

  try {
    // ── SINGLE BRAWLER PATH: delegate everything to Postgres RPC (only when region is ALL) ─────────────
    if (ids.length === 1 && (!region || region.toUpperCase() === "ALL")) {
      const primaryBrawlerId = ids[0];
      const primaryBrawlerName = params.brawlerNames?.[0];

      console.time(`rpc-brawler-${primaryBrawlerId}`);

      // Fire RPC + ban fetch in parallel
      const [rpcResult, banMatches] = await Promise.all([
        supabase.rpc("get_brawler_analytics", {
          p_brawler_id:    primaryBrawlerId,
          p_map_name:      mapName || "all",
          p_mode:          mode || "all",
          p_region:        region || "ALL",
          p_days:          typeof days === "number" && days > 0 ? days : 0,
          p_start_date:    startDate || null,
          p_end_date:      endDate || null,
          p_decisive_only: params.decisiveOnly ?? false,
        }),
        getBanMatches(
          primaryBrawlerId,
          mapName,
          days,
          startDate,
          endDate,
          region,
          primaryBrawlerName,
        ),
      ]);

      console.timeEnd(`rpc-brawler-${primaryBrawlerId}`);

      const rpc = rpcResult?.data as any;

      if (!rpcResult.error && rpc && rpc.totalMatchesAnalyzed > 0) {
        let teamStats = normalizeRpcTeamStats(rpc.teamStats);
        if (teamStats.length === 0) {
          const teamMatches = await getMatchesForBrawlers(
            [primaryBrawlerId],
            undefined,
            days,
            undefined,
            startDate,
            endDate,
            region,
            params.decisiveOnly,
          );
          teamStats = calculateTeamBrawlerStats(teamMatches, [primaryBrawlerId]);
        }

        // Ban stats still computed JS-side (db2 is separate table)
        const againstBans = calculateRealBanStats(
          banMatches,
          primaryBrawlerId,
          "against",
          params.banSize || 1,
          primaryBrawlerName,
        );
        const withBans = calculateRealBanStats(
          banMatches,
          primaryBrawlerId,
          "with",
          params.banSize || 1,
          primaryBrawlerName,
        );

        // Time series: RPC gives db1 portion; merge ban time series JS-side
        const rpcTimeSeries: TimeSeriesData[] = (rpc.timeSeries || []).map(
          (t: any) => ({ date: t.date, usage: t.usage, winRate: t.winRate, banRate: t.banRate ?? 0 }),
        );
        const timeSeries =
          banMatches.length > 0
            ? calculateTimeSeries([], ids, banMatches, primaryBrawlerName).map(
                (ts) => {
                  const fromRpc = rpcTimeSeries.find((r) => r.date === ts.date);
                  return fromRpc
                    ? { ...fromRpc, banRate: ts.banRate }
                    : ts;
                },
              )
            : rpcTimeSeries;

        const result: BrawlerStats = {
          overall: {
            totalGames:  rpc.overall.totalGames,
            wins:        rpc.overall.wins,
            losses:      rpc.overall.losses,
            winRate:     rpc.overall.winRate,
            avgDuration: 0,
          },
          against:     rpc.against     || [],
          with:        rpc.with        || [],
          againstBans,
          withBans,
          timeSeries,
          modeStats:   rpc.modeStats   || [],
          mapStats:    rpc.mapStats    || [],
          teamStats,
          lastUpdated: new Date().toISOString(),
          totalMatchesAnalyzed: rpc.totalMatchesAnalyzed,
          globalStats: {
            pickRate:   rpc.globalStats?.pickRate   ?? 0,
            banRate:    rpc.globalStats?.banRate     ?? 0,
            totalGames: rpc.globalStats?.totalGames ?? 0,
          },
        };

        cache.set(cacheKey, { data: result, timestamp: Date.now() });
        return result;
      }
    }

    // ── MULTI-BRAWLER PATH (duo/trio synergy): legacy JS aggregation ──────────
    // This path is only hit when ids.length > 1 (brawler combos).
    const primaryBrawlerId = ids[0];
    const primaryBrawlerName = params.brawlerNames?.[0];

    const [allMatches, banMatches] = await Promise.all([
      getMatchesForBrawlers(
        ids,
        undefined,
        days,
        undefined,
        startDate,
        endDate,
        region,
        params.decisiveOnly,
      ),
      getBanMatches(
        primaryBrawlerId,
        mapName,
        days,
        startDate,
        endDate,
        region,
        primaryBrawlerName,
      ),
    ]);

    if (!allMatches || allMatches.length === 0) {
      console.warn(
        `No matches found for brawlers ${idKey} (period: ${days || "all"}, region: ${region || "all"})`,
      );
      const empty = getEmptyResult();
      cache.set(cacheKey, { data: empty, timestamp: Date.now() });
      return empty;
    }

    // 2. On applique les filtres map/mode en mémoire pour les stats contextuelles
    let filteredMatches = allMatches;

    if (mapName && mapName.toLowerCase() !== "all") {
      filteredMatches = filteredMatches.filter(
        (m: MatchRow) => m.map === mapName,
      );
    }

    if (mode && mode.toLowerCase() !== "all") {
      filteredMatches = filteredMatches.filter(
        (m: MatchRow) => m.mode === mode,
      );
    }

    // 3. Fetch Total Global Games Count (for global rates)
    const totalGlobalGames = await getTotalMatchCount(
      mapName,
      days,
      startDate,
      endDate,
      mode,
      region,
    );

    // Calculate Global Pick Rate
    const pickRate =
      totalGlobalGames > 0
        ? (filteredMatches.length / totalGlobalGames) * 100
        : 0;

    // NOTE: Ban Rate for a trio is complex. For now, we use the first brawler's ban rate
    const banRate = 0; // simplified for trio

    // Stats calculations - use the full IDs where possible
    const primaryId = ids[0];
    const overall = calculateOverallStats(filteredMatches, ids);
    const against = calculateMatchups(
      filteredMatches,
      ids,
      "against",
      params.matchupSize || 1,
    );
    const withStats = calculateMatchups(
      filteredMatches,
      ids,
      "with",
      params.withSize || 1,
    );

    const againstBans = calculateRealBanStats(
      banMatches,
      primaryId,
      "against",
      params.banSize || 1,
      primaryBrawlerName,
    );
    const withBans = calculateRealBanStats(
      banMatches,
      primaryId,
      "with",
      params.banSize || 1,
      primaryBrawlerName,
    );

    const timeSeries = calculateTimeSeries(
      filteredMatches,
      ids,
      banMatches,
      primaryBrawlerName,
    );

    // Stats basées sur TOUS les matchs (contexte global pour le radar ET le map chart)
    const modeStats = calculateModeStats(allMatches, ids);
    const mapStats = calculateMapStats(allMatches, ids);
    const teamStats = calculateTeamBrawlerStats(allMatches, ids);

    const result: BrawlerStats = {
      overall,
      against,
      with: withStats,
      againstBans,
      withBans,
      timeSeries,
      modeStats,
      mapStats,
      teamStats,
      lastUpdated: new Date().toISOString(),
      totalMatchesAnalyzed: filteredMatches.length,
      globalStats: {
        pickRate,
        banRate,
        totalGames: totalGlobalGames,
      },
    };

    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (error) {
    console.error("Error calculating statistics:", error);
    return getEmptyResult();
  }
}

/* -------------------- getTotalMatchCount (NEW) -------------------- */
async function getTotalMatchCount(
  mapName?: string,
  days?: number,
  startDate?: string,
  endDate?: string,
  mode?: string,
  region?: string,
): Promise<number> {
  try {
    let query = supabase
      .from("DATABS")
      .select("match_hash", { count: "exact", head: true });
    // .in('type', ['scrim', 'tournament', 'Scrim', 'Tournament']) // broaden
    // Removing filter temporarily to fix "0 matches" bug report.

    // Apply same filters as getMatchesForBrawler
    if (startDate || endDate) {
      if (startDate) query = query.gte("date", startDate);
      if (endDate) query = query.lte("date", endDate);
      else query = query.lte("date", new Date().toISOString().split("T")[0]);
    } else if (typeof days === "number" && days > 0) {
      const dateThreshold = new Date();
      dateThreshold.setDate(dateThreshold.getDate() - days);
      query = query.gte("date", dateThreshold.toISOString().split("T")[0]);
    }

    if (mapName && mapName.toLowerCase() !== "all")
      query = query.eq("map", mapName);
    if (mode && mode.toLowerCase() !== "all") query = query.eq("mode", mode);

    if (region && region.toUpperCase() !== "ALL") {
      const r = region.trim();
      query = query.or(
        `average_region_team1.ilike.${r},average_region_team2.ilike.${r}`,
      );
    }

    const { count, error } = await withRetry(async () => await query);

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error("Error counting total matches:", error);
    return 0; // Safe fallback
  }
}

export async function calculateTeamStats(
  params: TeamAnalysisParams,
): Promise<BrawlerStats> {
  const playerTags = params.playerTags.map((t) => t.toUpperCase().trim());
  const { teamName, mapName, days, startDate, endDate, mode, region } = params;
  const cacheKey = `team-${teamName}-${mapName}-${days || "all"}-${startDate || "nostart"}-${endDate || "noend"}-${mode || "all"}-${region || "all"}-${params.matchupSize || 1}-${params.withSize || 1}-${params.banSize || 1}-decisive:${params.decisiveOnly || false}`;

  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data as BrawlerStats;
  }

  try {
    console.time(`rpc-team-${teamName}`);

    const [rpcResult, banMatches] = await Promise.all([
      supabase.rpc("get_team_analytics", {
        p_player_tags:   playerTags,
        p_map_name:      mapName || "all",
        p_mode:          mode || "all",
        p_region:        region || "ALL",
        p_days:          typeof days === "number" && days > 0 ? days : 0,
        p_start_date:    startDate || null,
        p_end_date:      endDate || null,
        p_decisive_only: params.decisiveOnly ?? false,
      }),
      getBanMatchesForTeam(
        teamName,
        playerTags,
        mapName,
        days,
        startDate,
        endDate,
        region,
      ),
    ]);

    console.timeEnd(`rpc-team-${teamName}`);

    if (rpcResult.error) {
      console.error("get_team_analytics RPC error:", rpcResult.error);
      throw rpcResult.error;
    }

    const rpc = rpcResult.data as any;

    if (!rpc || rpc.totalMatchesAnalyzed === 0) {
      console.warn(`No matches found for team ${teamName} via RPC`);
      const empty = getEmptyResult();
      cache.set(cacheKey, { data: empty, timestamp: Date.now() });
      return empty;
    }

    const againstBans = calculateTeamBans(
      banMatches,
      teamName,
      playerTags,
      "against",
      params.banSize || 1,
    );
    const withBans = calculateTeamBans(
      banMatches,
      teamName,
      playerTags,
      "with",
      params.banSize || 1,
    );

    // time series from RPC doesn't have ban info, same as brawlers. Team doesn't calculate banRate for timeSeries right now anyway.
    const timeSeries = rpc.timeSeries || [];

    const result: BrawlerStats = {
      overall: {
        totalGames:  rpc.overall.totalGames,
        wins:        rpc.overall.wins,
        losses:      rpc.overall.losses,
        winRate:     rpc.overall.winRate,
        avgDuration: 0,
      },
      against:     rpc.against     || [],
      with:        rpc.with        || [],
      againstBans,
      withBans,
      timeSeries,
      modeStats:   rpc.modeStats   || [],
      mapStats:    rpc.mapStats    || [],
      teamStats:   rpc.teamStats   || [],
      lastUpdated: new Date().toISOString(),
      totalMatchesAnalyzed: rpc.totalMatchesAnalyzed,
      globalStats: {
        pickRate: 0,
        banRate: 0,
        totalGames: 0,
      }, // Team stats don't use globalStats pick rate really
    };

    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (error) {
    console.error("Erreur calcul statistiques équipe:", error);
    return getEmptyResult();
  }
}

/* -------------------- BAN ANALYTICS (DB2) -------------------- */
interface BanMatchRow {
  match_uid: string;
  source: string;
  tournament_name: string;
  match_date: string;
  map_name: string;
  team_a_name: string;
  team_b_name: string;
  winner: string | null;

  // Picks (Text names or IDs?) - User request shows text null, but usually we need IDs probably.
  // DB1 used IDs in columns like team1_player1_brawler_id.
  // DB2 schema has 'pick1_team_a text null'. Let's assume it stores NAMES based on "pick1_team_a text null".
  // BUT the user says db2 is in the same project. If db1 uses IDs, db2 might use IDs too or Names.
  // Wait, the user schema says "pick1_team_a text null".
  // Code in getBanMatches will need to handle this.

  pick1_team_a: string;
  pick2_team_a: string;
  pick3_team_a: string;
  pick1_team_b: string;
  pick2_team_b: string;
  pick3_team_b: string;

  ban1_team_a: string | null;
  ban2_team_a: string | null;
  ban3_team_a: string | null;
  ban1_team_b: string | null;
  ban2_team_b: string | null;
  ban3_team_b: string | null;

  player1_tag_team_a: string | null;
  player2_tag_team_a: string | null;
  player3_tag_team_a: string | null;
  player1_tag_team_b: string | null;
  player2_tag_team_b: string | null;
  player3_tag_team_b: string | null;
}

async function getBanMatches(
  brawlerId: number,
  mapName?: string,
  days?: number,
  startDate?: string,
  endDate?: string,
  region?: string,
  brawlerName?: string,
): Promise<BanMatchRow[]> {
  const brawlerIdStr = brawlerId.toString();
  const searchVal = brawlerName || brawlerIdStr;

  const targetColumns = [
    "pick1_team_a",
    "pick2_team_a",
    "pick3_team_a",
    "pick1_team_b",
    "pick2_team_b",
    "pick3_team_b",
    "ban1_team_a",
    "ban2_team_a",
    "ban3_team_a",
    "ban1_team_b",
    "ban2_team_b",
    "ban3_team_b",
  ];

  const orConditions = targetColumns
    .map((col) => `${col}.eq.${searchVal}`)
    .join(",");

  const PAGE_SIZE = 1000;
  const allMatches: BanMatchRow[] = [];
  let page = 0;
  let hasMore = true;

  try {
    while (hasMore) {
      let query = supabase
        .from("db2")
        .select("*")
        .or(orConditions)
        .order("match_date", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (startDate || endDate) {
        if (startDate) query = query.gte("match_date", startDate);
        if (endDate) query = query.lte("match_date", endDate);
        else query = query.lte("match_date", new Date().toISOString());
      } else if (typeof days === "number" && days > 0) {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        query = query.gte("match_date", dateThreshold.toISOString());
      }

      if (mapName && mapName.toLowerCase() !== "all") {
        query = query.eq("map_name", mapName);
      }

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Query timeout (30s)")), 30000),
      );

      const { data, error } = await withRetry(async () => {
        const result = (await Promise.race([query, timeoutPromise])) as any;
        if (!result && !error) throw new Error("Empty response from database");
        return result;
      });

      if (error) throw error;

      const batch = (data || []) as BanMatchRow[];
      allMatches.push(...batch);

      hasMore = batch.length === PAGE_SIZE;
      page++;

      if (page >= 5000) {
        console.warn(
          `getBanMatches: reached pagination cap (${allMatches.length} rows)`,
        );
        break;
      }
    }
    return allMatches;
  } catch (error: any) {
    console.error("Error in getBanMatches:", error?.message || error);
    if (error?.message?.includes("Fetch")) {
      console.warn(
        "Network error detected. Check if an AdBlocker is blocking Supabase requests.",
      );
    }
    return [];
  }
}

async function getMapBanMatches(
  mapName: string,
  region?: string,
  days?: number,
  startDate?: string,
  endDate?: string,
): Promise<BanMatchRow[]> {
  const PAGE_SIZE = 1000;
  const allMatches: BanMatchRow[] = [];
  let page = 0;
  let hasMore = true;

  try {
    while (hasMore) {
      let query = supabase
        .from("db2")
        .select("*")
        .order("match_date", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (mapName && mapName.toLowerCase() !== "all") {
        query = query.eq("map_name", mapName);
      }

      if (startDate || endDate) {
        if (startDate) query = query.gte("match_date", startDate);
        if (endDate) query = query.lte("match_date", endDate);
      } else if (days && days > 0) {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        query = query.gte(
          "match_date",
          dateThreshold.toISOString().split("T")[0],
        );
      }

      if (region && region.toUpperCase() !== "ALL") {
        // In db2, region might be missing or different, but we try if available
        // Note: db2 schema currently doesn't show region clearly in the interface
      }

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Map Ban Query timeout (30s)")),
          30000,
        ),
      );

      const { data, error } = await withRetry(async () => {
        return (await Promise.race([query, timeoutPromise])) as any;
      });

      if (error) throw error;

      const batch = (data || []) as BanMatchRow[];
      allMatches.push(...batch);

      hasMore = batch.length === PAGE_SIZE;
      page++;

      if (page >= 5000) {
        console.warn(
          `getMapBanMatches: reached pagination cap (${allMatches.length} rows)`,
        );
        break;
      }
    }
    return allMatches;
  } catch (error) {
    console.error("Error in getMapBanMatches:", error);
    return [];
  }
}

function calculateRealBanStats(
  matches: BanMatchRow[],
  selectedBrawlerId: number,
  type: "against" | "with",
  size: number = 1,
  brawlerName?: string,
): MatchupStats[] {
  const brawlerIdStr = selectedBrawlerId.toString();
  const searchName = brawlerName || brawlerIdStr;
  const statsMap = new Map<
    string,
    { games: number; bans: number; winsWithBan: number }
  >();

  console.time(`calculateRealBanStats-${type}-x${size}`);

  // Create a lookup map for Name -> ID to resolve icons
  const brawlers = getAllBrawlers();
  const nameToIdMap = new Map<string, number>();
  brawlers.forEach((b) => {
    nameToIdMap.set(b.name.toLowerCase(), b.id);
  });

  matches.forEach((match) => {
    // ... (rest of the processing remains same until result conversion)
    // 1. Determine which team holds the selected brawler
    const teamA_Picks = [
      match.pick1_team_a,
      match.pick2_team_a,
      match.pick3_team_a,
    ];
    const teamB_Picks = [
      match.pick1_team_b,
      match.pick2_team_b,
      match.pick3_team_b,
    ];

    // Check equality with name OR string ID
    const isInTeamA = teamA_Picks.some(
      (p) => p === searchName || p === brawlerIdStr,
    );
    const isInTeamB = teamB_Picks.some(
      (p) => p === searchName || p === brawlerIdStr,
    );

    // If not found (maybe brawlerId is Name in DB2?), try lenient check?
    // For now strict. If data is empty, we'll see.
    if (!isInTeamA && !isInTeamB) return;

    // 2. Identify relevant bans
    // "against" -> Bans from the OPPOSING team
    // "with"    -> Bans from the SAME team

    let targetBans: (string | null)[] = [];

    if (type === "against") {
      targetBans = isInTeamA
        ? [match.ban1_team_b, match.ban2_team_b, match.ban3_team_b]
        : [match.ban1_team_a, match.ban2_team_a, match.ban3_team_a];
    } else {
      targetBans = isInTeamA
        ? [match.ban1_team_a, match.ban2_team_a, match.ban3_team_a]
        : [match.ban1_team_b, match.ban2_team_b, match.ban3_team_b];
    }

    // 3. Aggregate
    let ourTeamIsWinner = false;
    let opponentIsWinner = false;
    if (match.winner) {
      const w = match.winner.toLowerCase();

      const winnerIsA =
        w.includes("team_a") || w.includes("teama") || w === "a";
      const winnerIsB =
        w.includes("team_b") || w.includes("teamb") || w === "b";

      if (isInTeamA) {
        if (winnerIsA) ourTeamIsWinner = true;
        else if (winnerIsB) opponentIsWinner = true;
      } else if (isInTeamB) {
        if (winnerIsB) ourTeamIsWinner = true;
        else if (winnerIsA) opponentIsWinner = true;
      }
    }

    // Explicitly check for win based on perspective
    const banSuccess = type === "against" ? opponentIsWinner : ourTeamIsWinner;

    // Flatten bans
    // Filter out nulls and empty strings
    const uniqueBansSet = new Set(targetBans.filter((b): b is string => !!b));
    const bansList = Array.from(uniqueBansSet).sort();

    const combinations: string[][] = [];
    if (size === 1) {
      bansList.forEach((b) => combinations.push([b]));
    } else if (size === 2) {
      for (let i = 0; i < bansList.length; i++) {
        for (let j = i + 1; j < bansList.length; j++) {
          combinations.push([bansList[i], bansList[j]]);
        }
      }
    } else if (size === 3) {
      for (let i = 0; i < bansList.length; i++) {
        for (let j = i + 1; j < bansList.length; j++) {
          for (let k = j + 1; k < bansList.length; k++) {
            combinations.push([bansList[i], bansList[j], bansList[k]]);
          }
        }
      }
    }

    combinations.forEach((combo) => {
      const key = combo.join("+");
      const current = statsMap.get(key) || {
        games: 0,
        bans: 0,
        winsWithBan: 0,
      };
      current.games += 1;
      current.bans += 1;
      if (banSuccess) current.winsWithBan += 1;
      statsMap.set(key, current);
    });
  });

  // Convert to MatchupStats
  const results: MatchupStats[] = [];
  statsMap.forEach((val, key) => {
    const names = key.split("+");
    const ids = names.map((name) => nameToIdMap.get(name.toLowerCase()) || 0);

    results.push({
      brawlerId: size === 1 ? ids[0] || key : key,
      brawlerName: key,
      brawlerIds: ids,
      brawlerNames: names,
      games: val.games,
      wins: val.winsWithBan,
      losses: val.games - val.winsWithBan,
      winRate: val.games > 0 ? (val.winsWithBan / val.games) * 100 : 0,
      trend: "stable",
      change: 0,
    });
  });

  console.timeEnd(`calculateRealBanStats-${type}-x${size}`);
  return results.sort((a, b) => b.games - a.games);
}

/* -------------------- getAvailableMaps (optimisée locale) -------------------- */
export async function getAvailableMaps(): Promise<MapType[]> {
  return activeMaps as MapType[];
}

/* -------------------- getMatchesForBrawler (modifiée) -------------------- */
/**
 * Récupère les matchs liés à un brawler.
 * - Si `days` est défini -> filtre les X derniers jours
 * - Si `startDate` et/ou `endDate` sont définis -> filtre par plage de dates
 * - Sinon -> prend toute l'historique
 * Ne fixe PAS de limit par défaut (NO LIMIT) ; attention si table énorme.
 */
export async function getMatchesForBrawlers(
  brawlerIds: number[],
  mapName?: string,
  days?: number,
  mode?: string,
  startDate?: string,
  endDate?: string,
  region?: string,
  decisiveOnly?: boolean,
): Promise<MatchRow[]> {
  if (!brawlerIds || brawlerIds.length === 0) return [];

  // Pivot: Use the first brawler as the anchor for the database query
  const primaryId = brawlerIds[0].toString();
  const brawlerIdStrs = brawlerIds.map((id) => id.toString());

  const orConditions = [
    "team1_player1_brawler_id",
    "team1_player2_brawler_id",
    "team1_player3_brawler_id",
    "team2_player1_brawler_id",
    "team2_player2_brawler_id",
    "team2_player3_brawler_id",
  ]
    .map((col) => `${col}.eq.${primaryId}`)
    .join(",");

  // Paginate to bypass Supabase's 1000-row default limit
  const PAGE_SIZE = 1000;
  const allMatches: MatchRow[] = [];
  let page = 0;
  let hasMore = true;

  try {
    while (hasMore) {
      let query = supabase
        .from("DATABS")
        .select("*")
        .or(orConditions)
        .in("type", ["scrim", "tournament"])
        .order("date", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (startDate || endDate) {
        if (startDate) query = query.gte("date", startDate);
        if (endDate) query = query.lte("date", endDate);
        else query = query.lte("date", new Date().toISOString().split("T")[0]);
      } else if (typeof days === "number" && days > 0) {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        query = query.gte("date", dateThreshold.toISOString().split("T")[0]);
      }

      if (mapName && mapName.toLowerCase() !== "all")
        query = query.eq("map", mapName);
      if (mode && mode.toLowerCase() !== "all") query = query.eq("mode", mode);
      if (decisiveOnly) query = query.eq("is_decisive_game", true);

      const { data, error } = await withRetry(async () => (await query) as any);
      if (error) throw error;

      const batch = (data || []) as MatchRow[];
      allMatches.push(...batch);

      // If we got fewer rows than PAGE_SIZE, we've reached the end
      hasMore = batch.length === PAGE_SIZE;
      page++;

      // Safety cap to avoid infinite loops (max 50,000 rows)
      if (page >= 5000) {
        console.warn(
          `getMatchesForBrawlers: reached pagination cap (${allMatches.length} rows)`,
        );
        break;
      }
    }

    let filteredMatches = allMatches;
    if (region && region.toUpperCase() !== "ALL") {
      filteredMatches = allMatches.filter((match) =>
        matchBelongsToRegion(match, region)
      );
    }

    if (brawlerIds.length === 1) return filteredMatches;

    // If multiple brawlers, filter in memory for TRIO/DUO synergy
    return filteredMatches.filter((match) => {
      const team1 = [
        match.team1_player1_brawler_id,
        match.team1_player2_brawler_id,
        match.team1_player3_brawler_id,
      ];
      const team2 = [
        match.team2_player1_brawler_id,
        match.team2_player2_brawler_id,
        match.team2_player3_brawler_id,
      ];

      const hasAllInTeam1 = brawlerIdStrs.every((id) => team1.includes(id));
      const hasAllInTeam2 = brawlerIdStrs.every((id) => team2.includes(id));

      return hasAllInTeam1 || hasAllInTeam2;
    });
  } catch (error: any) {
    console.error("Error in getMatchesForBrawlers:", error?.message || error);
    return [];
  }
}

// Keep single version for backward compatibility where needed (though we'll update major calls)
async function getMatchesForBrawler(id: number, ...args: any[]) {
  return (getMatchesForBrawlers as any)([id], ...args);
}

async function getMapMatches(
  mapName: string,
  region?: string,
  days?: number,
  startDate?: string,
  endDate?: string,
  decisiveOnly?: boolean,
): Promise<MatchRow[]> {
  const PAGE_SIZE = 1000;
  const allMatches: MatchRow[] = [];
  let page = 0;
  let hasMore = true;

  try {
    while (hasMore) {
      let query = supabase
        .from("DATABS")
        .select("*")
        .in("type", ["scrim", "tournament"])
        .order("date", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (mapName && mapName.toLowerCase() !== "all") {
        query = query.eq("map", mapName);
      }

      if (startDate || endDate) {
        if (startDate) query = query.gte("date", startDate);
        if (endDate) query = query.lte("date", endDate);
      } else if (days && days > 0) {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        query = query.gte("date", dateThreshold.toISOString().split("T")[0]);
      }

      if (region && region.toUpperCase() !== "ALL") {
        const r = region.trim();
        query = query.or(
          `average_region_team1.ilike.${r},average_region_team2.ilike.${r}`,
        );
      }
      if (decisiveOnly) query = query.eq("is_decisive_game", true);

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Map Matches Query timeout (30s)")),
          30000,
        ),
      );

      const { data, error } = await withRetry(async () => {
        return (await Promise.race([query, timeoutPromise])) as any;
      });

      if (error) throw error;

      const batch = (data || []) as MatchRow[];
      allMatches.push(...batch);

      hasMore = batch.length === PAGE_SIZE;
      page++;

      if (page >= 5000) {
        console.warn(
          `getMapMatches: reached pagination cap (${allMatches.length} rows)`,
        );
        break;
      }
    }
    return allMatches;
  } catch (error) {
    console.error("Error in getMapMatches:", error);
    return [];
  }
}

/* -------------------- calculateOverallStats -------------------- */
function calculateOverallStats(
  matches: MatchRow[],
  selectedBrawlerIds: number | number[],
) {
  let totalGames = 0;
  let wins = 0;

  const idStrs = Array.isArray(selectedBrawlerIds)
    ? selectedBrawlerIds.map((id) => id.toString())
    : [selectedBrawlerIds.toString()];

  matches.forEach((match) => {
    // On assume que le match contient déjà les brawlers car il a été filtré en amont
    // On doit juste déterminer si "notre" équipe est équipe 1 ou 2.
    // Pour simplifier, on vérifie si le PREMIER brawler sélectionné est en équipe 1.
    const isInTeam1 = [
      match.team1_player1_brawler_id,
      match.team1_player2_brawler_id,
      match.team1_player3_brawler_id,
    ].includes(idStrs[0]);

    totalGames++;

    if (isInTeam1) {
      if (match.result_team1 === "victory") wins++;
    } else {
      if (match.result_team2 === "victory") wins++;
    }
  });

  return {
    totalGames,
    wins,
    losses: totalGames - wins,
    winRate: totalGames > 0 ? (wins / totalGames) * 100 : 0,
    avgDuration: calculateAverageDuration(matches),
  };
}

/* -------------------- calculateMatchups (modifiée : exclure selected brawler) -------------------- */
function calculateMatchups(
  matches: MatchRow[],
  selectedBrawlerIds: number | number[],
  type: "against" | "with",
  size: number = 1,
): MatchupStats[] {
  const idStrs = Array.isArray(selectedBrawlerIds)
    ? selectedBrawlerIds.map((id) => id.toString())
    : [selectedBrawlerIds.toString()];

  const matchupMap = new Map<
    string,
    {
      games: number;
      wins: number;
      brawlerNames: string[];
      brawlerIds: number[];
    }
  >();

  matches.forEach((match) => {
    const isInTeam1 = [
      match.team1_player1_brawler_id,
      match.team1_player2_brawler_id,
      match.team1_player3_brawler_id,
    ].includes(idStrs[0]);

    const result = isInTeam1
      ? match.result_team1?.toLowerCase()
      : match.result_team2?.toLowerCase();

    const isWin = result === "victory";
    const isLoss = result === "defeat";

    // 'Against' = Opponent Win (Our Loss) so we display the enemy's WR against us
    // 'With' = Our Win
    const matchupSuccess = type === "against" ? isLoss : isWin;

    let brawlersPool: Array<{ id: string; name: string }> = [];

    if (type === "against") {
      // Pool = opponent's brawlers
      brawlersPool = isInTeam1
        ? [
            {
              id: match.team2_player1_brawler_id,
              name: match.team2_player1_brawler,
            },
            {
              id: match.team2_player2_brawler_id,
              name: match.team2_player2_brawler,
            },
            {
              id: match.team2_player3_brawler_id,
              name: match.team2_player3_brawler,
            },
          ]
        : [
            {
              id: match.team1_player1_brawler_id,
              name: match.team1_player1_brawler,
            },
            {
              id: match.team1_player2_brawler_id,
              name: match.team1_player2_brawler,
            },
            {
              id: match.team1_player3_brawler_id,
              name: match.team1_player3_brawler,
            },
          ];
    } else {
      // Pool = teammates on our side
      brawlersPool = isInTeam1
        ? [
            {
              id: match.team1_player1_brawler_id,
              name: match.team1_player1_brawler,
            },
            {
              id: match.team1_player2_brawler_id,
              name: match.team1_player2_brawler,
            },
            {
              id: match.team1_player3_brawler_id,
              name: match.team1_player3_brawler,
            },
          ]
        : [
            {
              id: match.team2_player1_brawler_id,
              name: match.team2_player1_brawler,
            },
            {
              id: match.team2_player2_brawler_id,
              name: match.team2_player2_brawler,
            },
            {
              id: match.team2_player3_brawler_id,
              name: match.team2_player3_brawler,
            },
          ];
    }

    // Exclure ALL selected brawlers et unknown
    brawlersPool = brawlersPool.filter(
      (b) =>
        b.id && !idStrs.includes(b.id) && b.id !== "unknown" && b.id !== "",
    );

    // Générer les groupes (x1, x2, x3)
    const groups: Array<Array<{ id: string; name: string }>> = [];

    if (size === 1) {
      brawlersPool.forEach((b) => groups.push([b]));
    } else if (size === 2) {
      if (brawlersPool.length >= 2) {
        for (let i = 0; i < brawlersPool.length; i++) {
          for (let j = i + 1; j < brawlersPool.length; j++) {
            groups.push([brawlersPool[i], brawlersPool[j]]);
          }
        }
      }
    } else if (size === 3) {
      if (type === "against") {
        if (brawlersPool.length === 3) {
          groups.push(brawlersPool);
        }
      } else {
        // Pour "with", x3 est identique à x2 (car le 3ème est le selected)
        if (brawlersPool.length >= 2) {
          for (let i = 0; i < brawlersPool.length; i++) {
            for (let j = i + 1; j < brawlersPool.length; j++) {
              groups.push([brawlersPool[i], brawlersPool[j]]);
            }
          }
        }
      }
    }

    groups.forEach((group) => {
      // Sort to ensure consistency
      const sortedGroup = [...group].sort(
        (a, b) => parseInt(a.id) - parseInt(b.id),
      );
      const key = sortedGroup.map((b) => b.id).join("-");
      const names = sortedGroup.map((b) => b.name);
      const ids = sortedGroup.map((b) => parseInt(b.id));

      const current = matchupMap.get(key) || {
        games: 0,
        wins: 0,
        brawlerNames: names,
        brawlerIds: ids,
      };
      current.games += 1;
      if (matchupSuccess) current.wins += 1;
      matchupMap.set(key, current);
    });
  });

  const matchups: MatchupStats[] = [];
  matchupMap.forEach((stats, key) => {
    if (stats.games < 1) return;

    const winRate = (stats.wins / stats.games) * 100;

    matchups.push({
      brawlerId: size === 1 ? stats.brawlerIds[0] : key,
      brawlerName: stats.brawlerNames.join(" + "),
      brawlerIds: stats.brawlerIds,
      brawlerNames: stats.brawlerNames,
      games: stats.games,
      wins: stats.wins,
      losses: stats.games - stats.wins,
      winRate,
      trend: calculateTrend(stats.games, winRate),
      change: 0,
    });
  });

  return matchups.sort((a, b) => {
    // d'abord privilégier fiabilité (>=3 games), ensuite winRate
    const minGames = size === 1 ? 3 : 2; // Moins de matchs requis pour duos/trios car plus rares
    if (a.games >= minGames && b.games < minGames) return -1;
    if (b.games >= minGames && a.games < minGames) return 1;
    return b.winRate - a.winRate;
  });
}

/* -------------------- calculateModeStats (compatible ModeStats) -------------------- */
function calculateModeStats(
  matches: MatchRow[],
  selectedBrawlerIds: number | number[],
): ModeStats[] {
  const modeStatsMap = new Map<string, { games: number; wins: number }>();
  const idStrs = Array.isArray(selectedBrawlerIds)
    ? selectedBrawlerIds.map((id) => id.toString())
    : [selectedBrawlerIds.toString()];

  const primaryId = idStrs[0];

  matches.forEach((match) => {
    const isInTeam1 = [
      match.team1_player1_brawler_id,
      match.team1_player2_brawler_id,
      match.team1_player3_brawler_id,
    ].includes(primaryId);

    const isWin = isInTeam1
      ? match.result_team1 === "victory"
      : match.result_team2 === "victory";
    const current = modeStatsMap.get(match.mode) || { games: 0, wins: 0 };
    current.games += 1;
    if (isWin) current.wins += 1;
    modeStatsMap.set(match.mode, current);
  });

  const totalGames = matches.length;
  const result: ModeStats[] = [];

  modeStatsMap.forEach((stats, mode) => {
    if (stats.games < 3) return;
    const winRate = (stats.wins / stats.games) * 100;
    const pickRate = (stats.games / totalGames) * 100;
    result.push({
      mode,
      games: stats.games,
      winRate,
      pickRate,
      performance: calculateModePerformance(winRate, pickRate),
    });
  });

  return result.sort((a, b) => b.winRate - a.winRate);
}

/* -------------------- calculateMapStats (similaire à calculateModeStats) -------------------- */
function calculateMapStats(
  matches: MatchRow[],
  selectedBrawlerIds: number | number[],
): MapStats[] {
  const mapStatsMap = new Map<
    string,
    { games: number; wins: number; losses: number; draws: number; mode: string }
  >();
  const idStrs = Array.isArray(selectedBrawlerIds)
    ? selectedBrawlerIds.map((id) => id.toString())
    : [selectedBrawlerIds.toString()];

  const primaryId = idStrs[0];

  matches.forEach((match) => {
    const isInTeam1 = [
      match.team1_player1_brawler_id,
      match.team1_player2_brawler_id,
      match.team1_player3_brawler_id,
    ].includes(primaryId);

    const isWin = isInTeam1
      ? match.result_team1 === "victory"
      : match.result_team2 === "victory";
    const isLoss = isInTeam1
      ? match.result_team1 === "defeat"
      : match.result_team2 === "defeat";
    // Draw is implied if not win and not loss (or explicit 'draw')

    const mapKey = match.map || "Unknown";
    const current = mapStatsMap.get(mapKey) || {
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      mode: match.mode || "Unknown",
    };

    current.games += 1;
    if (isWin) current.wins += 1;
    else if (isLoss) current.losses += 1;
    else current.draws += 1;

    mapStatsMap.set(mapKey, current);
  });

  const totalGames = matches.length;
  const result: MapStats[] = [];

  mapStatsMap.forEach((stats, mapName) => {
    if (stats.games < 3) return;
    const winRate = (stats.wins / stats.games) * 100;
    const pickRate = (stats.games / totalGames) * 100;
    result.push({
      mapName,
      mode: stats.mode,
      games: stats.games,
      winRate,
      pickRate,
      wins: stats.wins,
      losses: stats.losses,
      draws: stats.draws,
      performance: calculateModePerformance(winRate, pickRate),
    });
  });

  return result.sort((a, b) => b.winRate - a.winRate);
}

function calculateTeamBrawlerStats(
  matches: MatchRow[],
  selectedBrawlerIds: number | number[],
): TeamBrawlerStats[] {
  const idStrs = Array.isArray(selectedBrawlerIds)
    ? selectedBrawlerIds.map((id) => id.toString())
    : [selectedBrawlerIds.toString()];

  const teamStatsMap = new Map<string, { games: number; wins: number }>();

  matches.forEach((match) => {
    const team1 = [
      match.team1_player1_brawler_id,
      match.team1_player2_brawler_id,
      match.team1_player3_brawler_id,
    ];
    const team2 = [
      match.team2_player1_brawler_id,
      match.team2_player2_brawler_id,
      match.team2_player3_brawler_id,
    ];

    const hasCompInTeam1 = idStrs.every((id) => team1.includes(id));
    const hasCompInTeam2 = idStrs.every((id) => team2.includes(id));

    if (!hasCompInTeam1 && !hasCompInTeam2) return;

    const rawTeamName = hasCompInTeam1 ? match.team1_name : match.team2_name;
    const teamName = normalizeTeamName(rawTeamName);
    if (!teamName) return;

    const current = teamStatsMap.get(teamName) || { games: 0, wins: 0 };
    current.games += 1;

    const result = hasCompInTeam1
      ? match.result_team1?.toLowerCase()
      : match.result_team2?.toLowerCase();

    if (result === "victory") current.wins += 1;
    teamStatsMap.set(teamName, current);
  });

  const result: TeamBrawlerStats[] = [];
  teamStatsMap.forEach((stats, teamName) => {
    if (stats.games < 1) return;
    result.push({
      teamName,
      games: stats.games,
      wins: stats.wins,
      winRate: stats.games > 0 ? (stats.wins / stats.games) * 100 : 0,
    });
  });

  return result.sort((a, b) => b.games - a.games || b.winRate - a.winRate);
}

function normalizeRpcTeamStats(value: any): TeamBrawlerStats[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const teamName = normalizeTeamName(item?.teamName ?? item?.team_name);
      const games = Number(item?.games ?? 0);
      const wins = Number(item?.wins ?? 0);
      const rawWinRate = item?.winRate ?? item?.win_rate;
      const winRate =
        rawWinRate === undefined || rawWinRate === null
          ? games > 0
            ? (wins / games) * 100
            : 0
          : Number(rawWinRate);

      if (!teamName || !Number.isFinite(games) || games <= 0) return null;

      return {
        teamName,
        games,
        wins: Number.isFinite(wins) ? wins : 0,
        winRate: Number.isFinite(winRate) ? winRate : 0,
      };
    })
    .filter((item): item is TeamBrawlerStats => item !== null)
    .sort((a, b) => b.games - a.games || b.winRate - a.winRate);
}

function normalizeTeamName(teamName?: string | null): string | null {
  const normalized = teamName?.trim();
  if (!normalized) return null;
  if (normalized === "//") return null;
  if (normalized.toLowerCase() === "unknown") return null;
  return normalized;
}

/* -------------------- calculateMapBrawlerAnalytics -------------------- */
/**
 * @deprecated Utilise désormais la RPC PostgreSQL `get_map_brawler_analytics`
 * via `getMapBrawlerAnalytics` (lib/analytics/mapAnalytics.ts).
 * Ce wrapper est conservé pour rétrocompatibilité avec les imports existants.
 *
 * Ancien comportement : fetch 50K+ lignes côté frontend + agrégation JS
 * Nouveau comportement : 1 appel RPC → PostgreSQL agrège → ~80 lignes retournées
 */
export async function calculateMapBrawlerAnalytics(
  mapName: string,
  region?: string,
  days?: number,
  startDate?: string,
  endDate?: string,
  decisiveOnly?: boolean,
): Promise<MapBrawlerStats[]> {
  const { getMapBrawlerAnalytics } =
    await import("@/lib/analytics/mapAnalytics");
  return getMapBrawlerAnalytics({
    mapName,
    region: region ?? "ALL",
    days: days ?? 0,
    startDate: startDate,
    endDate: endDate,
    decisiveOnly,
  });
}

/* -------------------- calculateTimeSeries -------------------- */
function calculateTimeSeries(
  matches: MatchRow[],
  selectedBrawlerIds: number | number[],
  banMatches: BanMatchRow[] = [],
  brawlerName?: string,
): TimeSeriesData[] {
  if (matches.length === 0 && banMatches.length === 0) return [];

  const idStrs = Array.isArray(selectedBrawlerIds)
    ? selectedBrawlerIds.map((id) => id.toString())
    : [selectedBrawlerIds.toString()];

  const primaryId = idStrs[0];
  const searchName = brawlerName?.toLowerCase();

  // 1. Determine date range (from both db1 and db2)
  const db1Dates = matches.map((m) => new Date(m.date).getTime());
  const db2Dates = banMatches.map((m) => new Date(m.match_date).getTime());
  const allDates = [...db1Dates, ...db2Dates];

  if (allDates.length === 0) return [];

  const minDate = Math.min(...allDates);
  const maxDate = Math.max(...allDates);
  const diffTime = Math.abs(maxDate - minDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  // 2. Choose granularity
  const isDaily = diffDays <= 60;

  const statsMap = new Map<
    string,
    { games: number; wins: number; bans: number; db2Games: number }
  >();

  // Accumulate DB1 (Usage & WinRate)
  matches.forEach((match) => {
    const date = new Date(match.date);
    let key = isDaily
      ? date.toISOString().split("T")[0]
      : getWeekStart(date).toISOString().split("T")[0];

    const isInTeam1 = [
      match.team1_player1_brawler_id,
      match.team1_player2_brawler_id,
      match.team1_player3_brawler_id,
    ].includes(primaryId);
    const isWin = isInTeam1
      ? match.result_team1 === "victory"
      : match.result_team2 === "victory";

    const current = statsMap.get(key) || {
      games: 0,
      wins: 0,
      bans: 0,
      db2Games: 0,
    };
    current.games += 1;
    if (isWin) current.wins += 1;
    statsMap.set(key, current);
  });

  // Accumulate DB2 (Ban Rate)
  // Logic: We count how many times it was banned in the fetched banMatches
  // Note: This matches the "Pick Rate" logic from db1 (Usage in fetched matches)
  banMatches.forEach((match) => {
    const date = new Date(match.match_date);
    let key = isDaily
      ? date.toISOString().split("T")[0]
      : getWeekStart(date).toISOString().split("T")[0];

    const current = statsMap.get(key) || {
      games: 0,
      wins: 0,
      bans: 0,
      db2Games: 0,
    };
    current.db2Games += 1; // Total matches for this brawler in DB2

    const bans = [
      match.ban1_team_a,
      match.ban2_team_a,
      match.ban3_team_a,
      match.ban1_team_b,
      match.ban2_team_b,
      match.ban3_team_b,
    ].map((b) => b?.toLowerCase());

    const isBanned =
      (searchName && bans.includes(searchName)) || bans.includes(primaryId);
    if (isBanned) current.bans += 1;

    statsMap.set(key, current);
  });

  const series: TimeSeriesData[] = [];
  statsMap.forEach((stats, key) => {
    series.push({
      date: key,
      usage: stats.games,
      winRate: stats.games > 0 ? (stats.wins / stats.games) * 100 : 0,
      banRate: stats.db2Games > 0 ? (stats.bans / stats.db2Games) * 100 : 0,
    });
  });

  const sortedSeries = series.sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  return isDaily ? sortedSeries.slice(-60) : sortedSeries.slice(-52);
}

/* -------------------- petits utilitaires -------------------- */
function calculateTrend(
  games: number,
  winRate: number,
): "up" | "stable" | "down" {
  if (games < 5) return "stable";
  if (winRate > 55) return "up";
  if (winRate < 45) return "down";
  return "stable";
}

function calculateMatchupChange(
  opponentId: number,
  selectedBrawlerId: number,
  type: "against" | "with",
  currentWinRate: number,
): number {
  if (currentWinRate > 60) return Math.random() * 5 + 1;
  if (currentWinRate < 40) return -(Math.random() * 5 + 1);
  return Math.random() * 6 - 3;
}

function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

function calculateAverageDuration(matches: MatchRow[]): number {
  if (matches.length === 0) return 0;
  const totalSeconds = matches.reduce((sum, match) => {
    const parts = (match.duration || "0:0").split(":").map(Number);
    const minutes = parts[0] || 0;
    const seconds = parts[1] || 0;
    return sum + minutes * 60 + seconds;
  }, 0);
  return totalSeconds / matches.length;
}

function calculateModePerformance(winRate: number, pickRate: number): string {
  if (winRate > 55 && pickRate > 15) return "excellent";
  if (winRate > 52 && pickRate > 10) return "good";
  if (winRate < 48) return "poor";
  return "average";
}

function calculateTeamPerformance(winRate: number, pickRate: number): string {
  // Simple heuristic for teams: WR/PR
  if (winRate > 55 && pickRate > 10) return "excellent";
  if (winRate > 50 && pickRate > 5) return "good";
  if (winRate < 45) return "poor";
  return "average";
}

function getEmptyResult(): BrawlerStats {
  const base: BaseBrawlerStats = {
    overall: {
      totalGames: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      avgDuration: 0,
    } as any,
    against: [],
    with: [],
    againstBans: [],
    withBans: [],
    timeSeries: [],
    modeStats: [],
    mapStats: [],
    teamStats: [],
    lastUpdated: new Date().toISOString(),
  } as unknown as BaseBrawlerStats;

  const extended: BrawlerStats = {
    ...base,
    totalMatchesAnalyzed: 0,
  };
  return extended;
}

/* -------------------- advanced functions (synergy / counters) -------------------- */
export async function getBrawlerSynergyMatrix(
  brawlerId: number,
  days: number = 30,
): Promise<Record<string, number>> {
  const matches = await getMatchesForBrawler(brawlerId, undefined, days);
  const synergyMap: Record<string, number> = {};
  const withMatchups = calculateMatchups(matches, brawlerId, "with");
  withMatchups.forEach((m) => {
    if (m.games >= 5) synergyMap[m.brawlerId.toString()] = m.winRate;
  });
  return synergyMap;
}

export async function getBrawlerCounterMatrix(
  brawlerId: number,
  days: number = 30,
): Promise<Record<string, number>> {
  const matches = await getMatchesForBrawler(brawlerId, undefined, days);
  const counterMap: Record<string, number> = {};
  const againstMatchups = calculateMatchups(matches, brawlerId, "against");
  againstMatchups.forEach((m) => {
    if (m.games >= 5) counterMap[m.brawlerId.toString()] = m.winRate;
  });
  return counterMap;
}

/* -------------------- getRawMatchesForDebug (exposé) -------------------- */
export async function getRawMatchesForDebug(
  brawlerId: number,
  limit: number = 10,
): Promise<MatchRow[]> {
  const brawlerIdStr = brawlerId.toString();
  const orCond = [
    `team1_player1_brawler_id.eq.${brawlerIdStr}`,
    `team1_player2_brawler_id.eq.${brawlerIdStr}`,
    `team1_player3_brawler_id.eq.${brawlerIdStr}`,
    `team2_player1_brawler_id.eq.${brawlerIdStr}`,
    `team2_player2_brawler_id.eq.${brawlerIdStr}`,
    `team2_player3_brawler_id.eq.${brawlerIdStr}`,
  ].join(",");

  const { data, error } = await supabase
    .from("DATABS")
    .select("*")
    .or(orCond)
    .in("type", ["scrim", "tournament"])
    .order("date", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Erreur debug:", error);
    return [];
  }

  console.log("Données brutes pour debug:", data?.length || 0);
  return (data || []) as MatchRow[];
}

/* -------------------- TEAM ANALYTICS HELPERS -------------------- */

function calculateTeamOverallStats(
  matches: MatchRow[],
  playerTags: string[],
  threshold: number,
) {
  let totalGames = 0;
  let wins = 0;

  matches.forEach((match) => {
    const team1Tags = [
      match.team1_player1_tag,
      match.team1_player2_tag,
      match.team1_player3_tag,
    ].map((t) => t?.toUpperCase().trim());
    const count1 = playerTags.filter((tag) => team1Tags.includes(tag)).length;

    const isTeam1 = count1 >= threshold;
    totalGames++;

    if (isTeam1) {
      if (match.result_team1?.toLowerCase() === "victory") wins++;
    } else {
      if (match.result_team2?.toLowerCase() === "victory") wins++;
    }
  });

  return {
    totalGames,
    wins,
    losses: totalGames - wins,
    winRate: totalGames > 0 ? (wins / totalGames) * 100 : 0,
    avgDuration: calculateAverageDuration(matches),
  };
}

function calculateTeamTimeSeries(
  matches: MatchRow[],
  playerTags: string[],
  threshold: number,
): TimeSeriesData[] {
  const statsMap = new Map<string, { games: number; wins: number }>();

  matches.forEach((match) => {
    const date = new Date(match.date);
    const key = date.toISOString().split("T")[0];

    const team1Tags = [
      match.team1_player1_tag,
      match.team1_player2_tag,
      match.team1_player3_tag,
    ];
    const isTeam1 =
      playerTags.filter((tag) => team1Tags.includes(tag)).length >= threshold;
    const isWin = isTeam1
      ? match.result_team1 === "victory"
      : match.result_team2 === "victory";

    const current = statsMap.get(key) || { games: 0, wins: 0 };
    current.games += 1;
    if (isWin) current.wins += 1;
    statsMap.set(key, current);
  });

  const series: TimeSeriesData[] = [];
  statsMap.forEach((stats, key) => {
    series.push({
      date: key,
      usage: stats.games,
      winRate: (stats.wins / stats.games) * 100,
      banRate: 0,
    });
  });

  return series.sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
}

function calculateTeamModeStats(
  matches: MatchRow[],
  playerTags: string[],
  threshold: number,
): ModeStats[] {
  const modeStatsMap = new Map<string, { games: number; wins: number }>();

  matches.forEach((match) => {
    const team1Tags = [
      match.team1_player1_tag,
      match.team1_player2_tag,
      match.team1_player3_tag,
    ];
    const isTeam1 =
      playerTags.filter((tag) => team1Tags.includes(tag)).length >= threshold;
    const isWin = isTeam1
      ? match.result_team1 === "victory"
      : match.result_team2 === "victory";

    const current = modeStatsMap.get(match.mode) || { games: 0, wins: 0 };
    current.games += 1;
    if (isWin) current.wins += 1;
    modeStatsMap.set(match.mode, current);
  });

  const totalGames = matches.length;
  const result: ModeStats[] = [];

  modeStatsMap.forEach((stats, mode) => {
    const winRate = (stats.wins / stats.games) * 100;
    const pickRate = (stats.games / totalGames) * 100;
    result.push({
      mode,
      games: stats.games,
      winRate,
      pickRate,
      performance: calculateTeamPerformance(winRate, pickRate),
    });
  });

  return result.sort((a, b) => b.winRate - a.winRate);
}

function calculateTeamMapStats(
  matches: MatchRow[],
  playerTags: string[],
  threshold: number,
): MapStats[] {
  const mapStatsMap = new Map<
    string,
    { games: number; wins: number; losses: number; draws: number; mode: string }
  >();

  matches.forEach((match) => {
    const team1Tags = [
      match.team1_player1_tag,
      match.team1_player2_tag,
      match.team1_player3_tag,
    ].map((t) => t?.toUpperCase().trim());
    const isTeam1 =
      playerTags.filter((tag) => team1Tags.includes(tag)).length >= threshold;
    const isWin = isTeam1
      ? match.result_team1?.toLowerCase() === "victory"
      : match.result_team2?.toLowerCase() === "victory";
    const isLoss = isTeam1
      ? match.result_team1?.toLowerCase() === "defeat"
      : match.result_team2?.toLowerCase() === "defeat";

    const mapKey = match.map || "Unknown";
    const current = mapStatsMap.get(mapKey) || {
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      mode: match.mode || "Unknown",
    };

    current.games += 1;
    if (isWin) current.wins += 1;
    else if (isLoss) current.losses += 1;
    else current.draws += 1;

    mapStatsMap.set(mapKey, current);
  });

  const totalGames = matches.length;
  const result: MapStats[] = [];

  mapStatsMap.forEach((stats, mapName) => {
    const winRate = (stats.wins / stats.games) * 100;
    const pickRate = (stats.games / totalGames) * 100;
    result.push({
      mapName,
      mode: stats.mode,
      games: stats.games,
      winRate,
      pickRate,
      wins: stats.wins,
      losses: stats.losses,
      draws: stats.draws,
      performance: calculateTeamPerformance(winRate, pickRate),
    });
  });

  return result.sort((a, b) => b.winRate - a.winRate);
}

function calculateTeamMatchups(
  matches: MatchRow[],
  playerTags: string[],
  threshold: number,
  type: "against" | "with",
  size: number = 1,
): MatchupStats[] {
  const matchupMap = new Map<
    string,
    {
      games: number;
      wins: number;
      brawlerNames: string[];
      brawlerIds: number[];
    }
  >();

  matches.forEach((match) => {
    const team1Tags = [
      match.team1_player1_tag,
      match.team1_player2_tag,
      match.team1_player3_tag,
    ].map((t) => t?.toUpperCase().trim());
    const isTeam1 =
      playerTags.filter((tag) => team1Tags.includes(tag)).length >= threshold;

    const isWin = isTeam1
      ? match.result_team1?.toLowerCase() === "victory"
      : match.result_team2?.toLowerCase() === "victory";

    const isLoss = isTeam1
      ? match.result_team1?.toLowerCase() === "defeat"
      : match.result_team2?.toLowerCase() === "defeat";

    // 'Against' = Opponent Win (Our Loss), so we display the enemy's WR against us
    // 'With' = Our Win
    const matchupSuccess = type === "against" ? isLoss : isWin;

    let brawlersPool: Array<{ id: string; name: string }> = [];

    if (type === "against") {
      // Brawlers on the opposing team
      brawlersPool = isTeam1
        ? [
            {
              id: match.team2_player1_brawler_id,
              name: match.team2_player1_brawler,
            },
            {
              id: match.team2_player2_brawler_id,
              name: match.team2_player2_brawler,
            },
            {
              id: match.team2_player3_brawler_id,
              name: match.team2_player3_brawler,
            },
          ]
        : [
            {
              id: match.team1_player1_brawler_id,
              name: match.team1_player1_brawler,
            },
            {
              id: match.team1_player2_brawler_id,
              name: match.team1_player2_brawler,
            },
            {
              id: match.team1_player3_brawler_id,
              name: match.team1_player3_brawler,
            },
          ];
    } else {
      // Brawlers on the same team that are NOT part of the core team players
      const sameTeamBrawlers = isTeam1
        ? [
            {
              id: match.team1_player1_brawler_id,
              name: match.team1_player1_brawler,
              tag: match.team1_player1_tag,
            },
            {
              id: match.team1_player2_brawler_id,
              name: match.team1_player2_brawler,
              tag: match.team1_player2_tag,
            },
            {
              id: match.team1_player3_brawler_id,
              name: match.team1_player3_brawler,
              tag: match.team1_player3_tag,
            },
          ]
        : [
            {
              id: match.team2_player1_brawler_id,
              name: match.team2_player1_brawler,
              tag: match.team2_player1_tag,
            },
            {
              id: match.team2_player2_brawler_id,
              name: match.team2_player2_brawler,
              tag: match.team2_player2_tag,
            },
            {
              id: match.team2_player3_brawler_id,
              name: match.team2_player3_brawler,
              tag: match.team2_player3_tag,
            },
          ];

      brawlersPool = sameTeamBrawlers.map((b) => ({ id: b.id, name: b.name }));
    }

    brawlersPool = brawlersPool.filter(
      (b) => b.id && b.id !== "unknown" && b.id !== "",
    );

    // Generate groups (x1, x2, x3)
    const groups: Array<Array<{ id: string; name: string }>> = [];
    if (size === 1) {
      brawlersPool.forEach((b) => groups.push([b]));
    } else if (size === 2 && brawlersPool.length >= 2) {
      for (let i = 0; i < brawlersPool.length; i++) {
        for (let j = i + 1; j < brawlersPool.length; j++) {
          groups.push([brawlersPool[i], brawlersPool[j]]);
        }
      }
    } else if (size === 3 && brawlersPool.length === 3) {
      groups.push(brawlersPool);
    }

    groups.forEach((group) => {
      const sortedGroup = [...group].sort(
        (a, b) => parseInt(a.id) - parseInt(b.id),
      );
      const key = sortedGroup.map((b) => b.id).join("-");
      const names = sortedGroup.map((b) => b.name);
      const ids = sortedGroup.map((b) => parseInt(b.id));

      const current = matchupMap.get(key) || {
        games: 0,
        wins: 0,
        brawlerNames: names,
        brawlerIds: ids,
      };
      current.games += 1;
      if (matchupSuccess) current.wins += 1;
      matchupMap.set(key, current);
    });
  });

  const results: MatchupStats[] = [];
  matchupMap.forEach((stats, key) => {
    const winRate = (stats.wins / stats.games) * 100;
    results.push({
      brawlerId: size === 1 ? stats.brawlerIds[0] : key,
      brawlerName: stats.brawlerNames.join(" + "),
      brawlerIds: stats.brawlerIds,
      brawlerNames: stats.brawlerNames,
      games: stats.games,
      wins: stats.wins,
      losses: stats.games - stats.wins,
      winRate,
      trend: calculateTrend(stats.games, winRate),
      change: 0,
    });
  });

  return results.sort((a, b) => b.games - a.games);
}

async function getBanMatchesForTeam(
  teamName: string,
  playerTags: string[],
  mapName?: string,
  days?: number,
  startDate?: string,
  endDate?: string,
  region?: string,
): Promise<BanMatchRow[]> {
  const PAGE_SIZE = 1000;
  const allMatches: BanMatchRow[] = [];
  let page = 0;
  let hasMore = true;

  try {
    let orConditions = `team_a_name.ilike.%${teamName}%,team_b_name.ilike.%${teamName}%`;

    if (playerTags.length > 0) {
      const tagCols = [
        "player1_tag_team_a",
        "player2_tag_team_a",
        "player3_tag_team_a",
        "player1_tag_team_b",
        "player2_tag_team_b",
        "player3_tag_team_b",
      ];
      const tagOrs = tagCols
        .map((col) => {
          return playerTags.map((tag) => `${col}.eq.${tag}`).join(",");
        })
        .join(",");
      orConditions += `,${tagOrs}`;
    }

    while (hasMore) {
      let query = supabase
        .from("db2")
        .select("*")
        .or(orConditions)
        .order("match_date", { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (startDate || endDate) {
        if (startDate) query = query.gte("match_date", startDate);
        if (endDate) query = query.lte("match_date", endDate);
      } else if (typeof days === "number" && days > 0) {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        query = query.gte("match_date", dateThreshold.toISOString());
      }

      if (mapName && mapName.toLowerCase() !== "all") {
        query = query.eq("map_name", mapName);
      }

      const { data, error } = await withRetry(async () => {
        return (await query) as any;
      });

      if (error) throw error;

      const batch = (data || []) as BanMatchRow[];
      allMatches.push(...batch);

      hasMore = batch.length === PAGE_SIZE;
      page++;

      if (page >= 5000) {
        console.warn(
          `getBanMatchesForTeam: reached pagination cap (${allMatches.length} rows)`,
        );
        break;
      }
    }
    return allMatches;
  } catch (error) {
    console.error("Error in getBanMatchesForTeam:", error);
    return [];
  }
}

function calculateTeamBans(
  matches: BanMatchRow[],
  targetTeamName: string,
  playerTags: string[],
  type: "against" | "with",
  size: number = 1,
): MatchupStats[] {
  const statsMap = new Map<
    string,
    { games: number; bans: number; winsWithBan: number }
  >();
  const brawlers = getAllBrawlers();
  const nameToIdMap = new Map<string, number>();
  brawlers.forEach((b) => nameToIdMap.set(b.name.toLowerCase(), b.id));

  matches.forEach((match) => {
    // Identification par tags (plus fiable) ou par nom
    const tagsA = [
      match.player1_tag_team_a,
      match.player2_tag_team_a,
      match.player3_tag_team_a,
    ].map((t) => t?.toUpperCase().trim());
    const tagsB = [
      match.player1_tag_team_b,
      match.player2_tag_team_b,
      match.player3_tag_team_b,
    ].map((t) => t?.toUpperCase().trim());

    const countA = playerTags.filter((tag) => tagsA.includes(tag)).length;
    const countB = playerTags.filter((tag) => tagsB.includes(tag)).length;

    const isTeamA =
      countA >= 2 ||
      (match.team_a_name &&
        match.team_a_name.toLowerCase().includes(targetTeamName.toLowerCase()));
    const isTeamB =
      countB >= 2 ||
      (match.team_b_name &&
        match.team_b_name.toLowerCase().includes(targetTeamName.toLowerCase()));

    if (!isTeamA && !isTeamB) return;

    let targetBans: (string | null)[] = [];
    if (type === "against") {
      targetBans = isTeamA
        ? [match.ban1_team_b, match.ban2_team_b, match.ban3_team_b]
        : [match.ban1_team_a, match.ban2_team_a, match.ban3_team_a];
    } else {
      targetBans = isTeamA
        ? [match.ban1_team_a, match.ban2_team_a, match.ban3_team_a]
        : [match.ban1_team_b, match.ban2_team_b, match.ban3_team_b];
    }

    let ourTeamIsWinner = false;
    let opponentIsWinner = false;
    if (match.winner) {
      const w = match.winner.toLowerCase();
      const targetLower = targetTeamName.toLowerCase();

      const winnerIsA =
        w.includes("team_a") ||
        w === "a" ||
        match.team_a_name?.toLowerCase().includes(targetLower);
      const winnerIsB =
        w.includes("team_b") ||
        w === "b" ||
        match.team_b_name?.toLowerCase().includes(targetLower);

      if (isTeamA) {
        if (winnerIsA) ourTeamIsWinner = true;
        else if (winnerIsB) opponentIsWinner = true;
      } else if (isTeamB) {
        if (winnerIsB) ourTeamIsWinner = true;
        else if (winnerIsA) opponentIsWinner = true;
      }
    }

    // Explicitly check for win based on perspective
    const banSuccess = type === "against" ? opponentIsWinner : ourTeamIsWinner;

    const bansList = Array.from(
      new Set(targetBans.filter((b): b is string => !!b)),
    ).sort();
    const combinations: string[][] = [];

    if (size === 1) bansList.forEach((b) => combinations.push([b]));
    else if (size === 2) {
      for (let i = 0; i < bansList.length; i++) {
        for (let j = i + 1; j < bansList.length; j++)
          combinations.push([bansList[i], bansList[j]]);
      }
    } else if (size === 3 && bansList.length >= 3) {
      for (let i = 0; i < bansList.length; i++) {
        for (let j = i + 1; j < bansList.length; j++) {
          for (let k = j + 1; k < bansList.length; k++)
            combinations.push([bansList[i], bansList[j], bansList[k]]);
        }
      }
    }

    combinations.forEach((combo) => {
      const key = combo.join("+");
      const current = statsMap.get(key) || {
        games: 0,
        bans: 0,
        winsWithBan: 0,
      };
      current.games += 1;
      current.bans += 1;
      if (banSuccess) current.winsWithBan += 1;
      statsMap.set(key, current);
    });
  });

  const results: MatchupStats[] = [];
  statsMap.forEach((val, key) => {
    const names = key.split("+");
    const ids = names.map((name) => nameToIdMap.get(name.toLowerCase()) || 0);
    results.push({
      brawlerId: size === 1 ? ids[0] || key : key,
      brawlerName: key,
      brawlerIds: ids,
      brawlerNames: names,
      games: val.games,
      wins: val.winsWithBan,
      losses: val.games - val.winsWithBan,
      winRate: (val.winsWithBan / val.games) * 100,
      trend: "stable",
      change: 0,
    });
  });

  return results.sort((a, b) => b.games - a.games);
}

export interface PredictionStatsParams {
  playerTags: string[];
  teamName: string;
  mapName?: string;
  brawlerId?: number | string;
  mode?: string;
  region?: string;
  type: "against" | "with";
  matchupSize?: number;
  days?: number;
  startDate?: string;
  endDate?: string;
}

export async function calculateDraftPredictionStats(
  params: TeamAnalysisParams & { type: "against" | "with" },
  brawlerId?: string,
): Promise<BrawlerStats> {
  const {
    teamName,
    mapName,
    type,
    days,
    startDate,
    endDate,
    matchupSize = 1,
    region,
  } = params;

  const playerTags = params.playerTags.map((t) => t.toUpperCase().trim());

  const cacheKey = `pred-full-${teamName}-${mapName}-${brawlerId}-${params.mode}-${region}-${type}-${matchupSize}-${days}-${startDate}-${endDate}-decisive:${params.decisiveOnly || false}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data as BrawlerStats;
  }

  const allBrawlers = await getAllBrawlers();
  const nameToIdMap = new Map<string, number>();
  allBrawlers.forEach((b) => nameToIdMap.set(b.name.toLowerCase(), b.id));

  let targetBrawlerName: string | null = null;
  if (brawlerId && brawlerId !== "all") {
    const brawler = allBrawlers.find(
      (b) => b.id.toString() === brawlerId.toString(),
    );
    if (brawler) targetBrawlerName = brawler.name;
  }

  const [rpcResult, banMatches] = await Promise.all([
    supabase.rpc("get_team_draft_prediction", {
      p_player_tags: playerTags,
      p_target_brawler: targetBrawlerName,
      p_type: type,
      p_matchup_size: matchupSize,
      p_map_name: mapName || "all",
      p_mode: params.mode || "all",
      p_region: region || "ALL",
      p_days: typeof days === "number" && days > 0 ? days : 0,
      p_start_date: startDate || null,
      p_end_date: endDate || null,
    }),
    getBanMatchesForTeam(
      teamName,
      playerTags,
      mapName,
      days,
      startDate,
      endDate,
      region,
    ),
  ]);

  if (rpcResult.error) {
    console.error("RPC Error get_team_draft_prediction:", rpcResult.error);
    return getEmptyResult();
  }

  const rpc = rpcResult.data as any;

  if (!rpc || rpc.totalMatchesAnalyzed === 0) {
    return getEmptyResult();
  }

  let predictionResults: MatchupStats[] = (rpc.predictionResults || []).map((r: any) => {
    const names = r.brawlerName.split("+");
    const ids = names.map((name: string) => nameToIdMap.get(name.toLowerCase()) || 0);
    return {
      brawlerId: matchupSize === 1 ? ids[0] || r.brawlerName : r.brawlerName,
      brawlerName: r.brawlerName,
      brawlerIds: ids,
      brawlerNames: names,
      games: r.games,
      wins: r.wins,
      losses: r.losses,
      winRate: r.winRate,
      trend: r.trend,
      change: r.change,
    };
  });

  const againstBans = calculateTeamBans(
    banMatches,
    teamName,
    playerTags,
    "against",
    1,
  );
  const withBans = calculateTeamBans(
    banMatches,
    teamName,
    playerTags,
    "with",
    1,
  );

  const result: BrawlerStats = {
    overall: {
      totalGames: rpc.overall.totalGames,
      wins: rpc.overall.wins,
      losses: rpc.overall.losses,
      winRate: rpc.overall.winRate,
      avgDuration: 0,
    },
    against: type === "against" ? predictionResults : [],
    with: type === "with" ? predictionResults : [],
    againstBans,
    withBans,
    timeSeries: rpc.timeSeries || [],
    modeStats: rpc.modeStats || [],
    mapStats: rpc.mapStats || [],
    lastUpdated: new Date().toISOString(),
    totalMatchesAnalyzed: rpc.totalMatchesAnalyzed,
  };

  cache.set(cacheKey, { data: result, timestamp: Date.now() });
  return result;
}

/* -------------------- cache clear util -------------------- */
export function clearAnalyticsCache() {
  cache.clear();
  console.log("Cache analytics vidé");
}

// update v1.1
