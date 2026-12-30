import { supabase } from "@/lib/supabaseClient";
import { getMapBrawlerAnalytics, getMapBrawlerBans } from "./mapAnalytics";
import { calculateBrawlerStats } from "./calculations";
import { getBestBansWithBrawler } from "./brawlerDeepDive";
import { normTag, resolveOurSide, toIntOrNull, RawRow } from "./teamDeepDive";
import type { Team } from "@/lib/teams";
import type { MatchupStats } from "@/types/brawlers";

/**
 * Pesos por orden de mapa (M1 -> M5).
 * M1-M3 se juegan siempre; M4 y M5 tienen menos probabilidad de jugarse.
 */
export const SERIES_MAP_WEIGHTS = [1.15, 1.12, 1.08, 0.92, 0.80] as const;

export interface SeriesMapInput {
  mapIndex: number; // 0..4 (M1..M5)
  id: number;
  name: string;
  mode?: string;
  imageUrl?: string;
}

export interface SeriesImpactParams {
  maps: SeriesMapInput[];
  region: string;
  days: number;
  startDate?: string;
  endDate?: string;
  decisiveOnly: boolean;
  localTeam?: Team | null;
  opponentTeam?: Team | null;
  topN?: number; // default 15
}

export interface PerMapBrawlerSnapshot {
  mapIndex: number; // 0..4 (M1..M5)
  mapName: string;
  mapId: number;
  mode?: string;
  weight: number;
  rank: number | null; // 70/30 blended position when opponent has data on this map, else meta rank
  metaRank: number | null;
  enemyRank: number | null;
  isTop15: boolean;
  games: number;
  wins: number;
  winRate: number;
  pickRate: number;
  banRate: number;
  impact: number;
  localPicks: number;
  localWinRate: number | null;
  enemyPicks: number;
  enemyWinRate: number | null;
}

export interface SeriesActionBadge {
  type: "burn" | "save";
  targetMapIndex: number; // exact 0..4 map (M1..M5) where to BURN or SAVE
  reasonEn: string;
  reasonJa: string;
}

export interface SeriesImpactBrawler {
  brawlerId: number;
  brawlerName: string;
  avgPos: number; // Average rank position across its Top 15 maps (or active maps)
  weightedSortScore: number; // Internal 0..100+ ranking score (70% Opponent / 30% Meta when opponent selected)
  top15Count: number; // How many of the selected maps it is Top 15 (by Impact) on
  activeMapsCount: number;
  avgPickRate: number;
  avgWinRate: number;
  avgBanRate: number;
  totalGames: number;
  localTotalPicks: number;
  enemyTotalPicks: number;
  actionBadge: SeriesActionBadge | null;
  bestMapIndex: number; // 0..4 where it ranks best
  perMap: PerMapBrawlerSnapshot[];
}

export interface SeriesImpactResult {
  brawlers: SeriesImpactBrawler[];
  totalMapsEvaluated: number;
}

export interface SeriesBrawlerDetail {
  brawlerId: number;
  brawlerName: string;
  scopeMapName: string; // "all" or specific map name
  totalGames: number;
  winRate: number;
  bestWith: MatchupStats[];
  bestAgainst: MatchupStats[];
  bestBans: MatchupStats[];
}

interface TeamMapData {
  // key: `${brawlerId}::${mapLower}`
  byBrawlerMap: Map<string, { games: number; wins: number; name: string }>;
  // key: mapLower -> total games played by this team on that map
  totalGamesByMap: Map<string, number>;
}

async function fetchTeamSeriesData(
  team: Team | null | undefined,
  mapNames: string[],
  params: { days: number; startDate?: string; endDate?: string; decisiveOnly: boolean }
): Promise<TeamMapData> {
  const empty: TeamMapData = {
    byBrawlerMap: new Map(),
    totalGamesByMap: new Map(),
  };
  if (!team || team.players.length === 0 || mapNames.length === 0) return empty;

  const tags = team.players.map((p) => normTag(p.TAG)).filter(Boolean);
  if (tags.length === 0) return empty;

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

  const selectCols =
    "id, date, map, is_decisive_game, result_team1, result_team2, " +
    "team1_player1_tag, team1_player1_brawler_id, team1_player1_brawler, " +
    "team1_player2_tag, team1_player2_brawler_id, team1_player2_brawler, " +
    "team1_player3_tag, team1_player3_brawler_id, team1_player3_brawler, " +
    "team2_player1_tag, team2_player1_brawler_id, team2_player1_brawler, " +
    "team2_player2_tag, team2_player2_brawler_id, team2_player2_brawler, " +
    "team2_player3_tag, team2_player3_brawler_id, team2_player3_brawler";

  let query = supabase
    .from("DATABS")
    .select(selectCols)
    .or(orConditions)
    .in("type", ["scrim", "tournament"])
    .in("map", mapNames)
    .order("date", { ascending: false })
    .limit(1000);

  if (params.startDate || params.endDate) {
    if (params.startDate) query = query.gte("date", params.startDate);
    if (params.endDate) query = query.lte("date", params.endDate);
  } else if (params.days > 0) {
    const threshold = new Date();
    threshold.setDate(threshold.getDate() - params.days);
    query = query.gte("date", threshold.toISOString().split("T")[0]);
  }
  if (params.decisiveOnly) query = query.eq("is_decisive_game", true);

  const { data, error } = await query;
  if (error || !data) return empty;

  const byBrawlerMap = new Map<string, { games: number; wins: number; name: string }>();
  const totalGamesByMap = new Map<string, number>();

  for (const row of data as unknown as RawRow[]) {
    const side = resolveOurSide(row, tags);
    if (!side) continue;
    const rawRes = (side === "team1" ? row.result_team1 : row.result_team2 || "").toLowerCase();
    const won = rawRes === "victory" || rawRes === "win";
    const mapLower = (row.map || "").trim().toLowerCase();

    totalGamesByMap.set(mapLower, (totalGamesByMap.get(mapLower) || 0) + 1);

    for (const i of [1, 2, 3] as const) {
      const bId = toIntOrNull((row as any)[`${side}_player${i}_brawler_id`]);
      if (!bId) continue;
      const bName = String((row as any)[`${side}_player${i}_brawler`] || "").trim();

      const mapKey = `${bId}::${mapLower}`;
      const curM = byBrawlerMap.get(mapKey) || { games: 0, wins: 0, name: bName };
      curM.games++;
      if (won) curM.wins++;
      if (!curM.name && bName) curM.name = bName;
      byBrawlerMap.set(mapKey, curM);
    }
  }

  return { byBrawlerMap, totalGamesByMap };
}

/**
 * Calcula los brawlers más importantes en una serie de hasta 5 mapas (M1 -> M5).
 * - Top 15 por mapa ordenado por IMPACT real: WR * Games^0.7.
 * - Incluye Ban Rate real por mapa (getMapBrawlerBans).
 * - Si hay Opponent seleccionado: el ranking pesa 70% Opponent / 30% Meta general.
 * - Local Team NO afecta al ranking: solo sirve para las notas SAVE M3-5 / BURN M1-2.
 */
export async function calculateSeriesImpact(
  params: SeriesImpactParams
): Promise<SeriesImpactResult> {
  const validMaps = params.maps.filter((m) => m && m.name);
  if (validMaps.length === 0) {
    return { brawlers: [], totalMapsEvaluated: 0 };
  }

  const topN = params.topN ?? 15;
  const mapNames = validMaps.map((m) => m.name);
  const hasOpponent = !!params.opponentTeam;
  const hasLocal = !!params.localTeam;

  // 1. Fetch picks/WR + real bans for every map + optional team data in parallel
  const [perMapAnalytics, perMapBans, localData, enemyData] = await Promise.all([
    Promise.all(
      validMaps.map((m) =>
        getMapBrawlerAnalytics({
          mapName: m.name,
          region: params.region,
          days: params.days,
          startDate: params.startDate,
          endDate: params.endDate,
          decisiveOnly: params.decisiveOnly,
        })
      )
    ),
    Promise.all(
      validMaps.map((m) =>
        getMapBrawlerBans(
          {
            mapName: m.name,
            region: params.region,
            days: params.days,
            startDate: params.startDate,
            endDate: params.endDate,
            decisiveOnly: params.decisiveOnly,
          },
          120
        ).catch(() => [])
      )
    ),
    fetchTeamSeriesData(params.localTeam, mapNames, params),
    fetchTeamSeriesData(params.opponentTeam, mapNames, params),
  ]);

  // 2. Rank brawlers on each map by REAL IMPACT (winRate * games^0.7) and merge real banRate
  type RankedEntry = {
    brawlerId: number;
    brawlerName: string;
    rank: number;
    games: number;
    wins: number;
    winRate: number;
    pickRate: number;
    banRate: number;
    impact: number;
  };

  const mapRankedLookups: Map<number, RankedEntry>[] = [];
  const allBrawlersSeen = new Map<number, string>();

  for (let i = 0; i < validMaps.length; i++) {
    const rawList = perMapAnalytics[i] || [];
    const banList = perMapBans[i] || [];
    const banRateById = new Map<number, number>();
    for (const b of banList) {
      banRateById.set(b.brawlerId, b.banRate);
    }

    const withImpact = rawList
      .filter((r) => r.games > 0)
      .map((r) => {
        const realBanRate = banRateById.get(r.brawlerId) ?? r.banRate ?? 0;
        const impact = r.winRate * Math.pow(r.games, 0.7);
        return {
          brawlerId: r.brawlerId,
          brawlerName: r.brawlerName,
          games: r.games,
          wins: r.wins,
          winRate: r.winRate,
          pickRate: r.pickRate,
          banRate: realBanRate,
          impact,
        };
      })
      .sort((a, b) => {
        if (b.impact !== a.impact) return b.impact - a.impact;
        return b.games - a.games;
      });

    const lookup = new Map<number, RankedEntry>();
    withImpact.forEach((row, idx) => {
      allBrawlersSeen.set(row.brawlerId, row.brawlerName);
      lookup.set(row.brawlerId, {
        ...row,
        rank: idx + 1,
      });
    });
    mapRankedLookups.push(lookup);
  }

  // Also build per-map opponent impact rankings (WR * games^0.7) when opponent has games
  const mapEnemyRankLookups: Map<number, number>[] = [];
  const mapEnemyMaxRank: number[] = [];

  for (let i = 0; i < validMaps.length; i++) {
    const mapLower = validMaps[i].name.trim().toLowerCase();
    const enemyEntries: { brawlerId: number; impact: number; games: number }[] = [];

    if (hasOpponent) {
      for (const [key, st] of enemyData.byBrawlerMap.entries()) {
        const [idStr, mName] = key.split("::");
        if (mName !== mapLower) continue;
        const bId = Number(idStr);
        if (!bId || st.games <= 0) continue;
        if (!allBrawlersSeen.has(bId) && st.name) {
          allBrawlersSeen.set(bId, st.name);
        }
        const wr = (st.wins / st.games) * 100;
        enemyEntries.push({
          brawlerId: bId,
          impact: wr * Math.pow(st.games, 0.7),
          games: st.games,
        });
      }
    }

    enemyEntries.sort((a, b) => b.impact - a.impact || b.games - a.games);
    const eLookup = new Map<number, number>();
    enemyEntries.forEach((e, idx) => eLookup.set(e.brawlerId, idx + 1));
    mapEnemyRankLookups.push(eLookup);
    mapEnemyMaxRank.push(enemyEntries.length);
  }

  const weights = validMaps.map((m) => SERIES_MAP_WEIGHTS[m.mapIndex] ?? 1.0);
  const totalSeriesWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const maxMetaWeightedPts = topN * totalSeriesWeight;

  // Check if opponent actually has games on these maps (so 70/30 only activates when opponent has data)
  const opponentTotalSeriesGames = Array.from(enemyData.totalGamesByMap.values()).reduce(
    (a, b) => a + b,
    0
  );
  const useOpponentWeighting = hasOpponent && opponentTotalSeriesGames > 0;

  // 3. Aggregate each brawler across the selected maps
  const scored: SeriesImpactBrawler[] = [];

  for (const [brawlerId, brawlerName] of allBrawlersSeen.entries()) {
    const perMap: PerMapBrawlerSnapshot[] = [];
    let top15Count = 0;
    let activeMapsCount = 0;
    let sumTop15Ranks = 0;
    let sumAllRanks = 0;
    let rankCount = 0;

    let metaWeightedPts = 0;
    let blendedWeightedPts = 0;
    let enemyMapsPlayed = 0;

    let sumPickRate = 0;
    let sumBanRate = 0;
    let totalGames = 0;
    let totalWins = 0;
    let localTotalPicks = 0;
    let enemyTotalPicks = 0;

    let earlyMetaPts = 0; // M1-M2
    let lateMetaPts = 0;  // M3-M5
    let enemyEarlyPicks = 0;
    let enemyLatePicks = 0;
    let enemyLateWins = 0;
    let localEarlyPicks = 0;
    let localLatePicks = 0;
    let localLateWins = 0;
    let bestMapIndex = validMaps[0].mapIndex;
    let bestRank = 999;

    for (let i = 0; i < validMaps.length; i++) {
      const m = validMaps[i];
      const w = weights[i];
      const entry = mapRankedLookups[i].get(brawlerId);
      const mapLower = m.name.trim().toLowerCase();

      const localStat = localData.byBrawlerMap.get(`${brawlerId}::${mapLower}`);
      const enemyStat = enemyData.byBrawlerMap.get(`${brawlerId}::${mapLower}`);
      const lPicks = localStat?.games || 0;
      const ePicks = enemyStat?.games || 0;
      const lWR = localStat && localStat.games > 0 ? (localStat.wins / localStat.games) * 100 : null;
      const eWR = enemyStat && enemyStat.games > 0 ? (enemyStat.wins / enemyStat.games) * 100 : null;

      localTotalPicks += lPicks;
      enemyTotalPicks += ePicks;
      if (ePicks > 0) enemyMapsPlayed++;

      // Local/Enemy late tracking (Local used ONLY for SAVE/BURN notes, NEVER for ranking)
      if (m.mapIndex <= 1) {
        enemyEarlyPicks += ePicks;
        localEarlyPicks += lPicks;
      } else {
        enemyLatePicks += ePicks;
        enemyLateWins += enemyStat?.wins || 0;
        localLatePicks += lPicks;
        localLateWins += localStat?.wins || 0;
      }

      const metaRank = entry ? entry.rank : null;
      const enemyRank = mapEnemyRankLookups[i].get(brawlerId) ?? null;
      const enemyHasDataOnMap = mapEnemyMaxRank[i] > 0;

      // 70% Opponent / 30% Meta blended position on this map
      let rank: number | null = metaRank;
      if (useOpponentWeighting && enemyHasDataOnMap) {
        const effMeta = metaRank ?? 25;
        const effEnemy = enemyRank ?? Math.max(16, mapEnemyMaxRank[i] + 2);
        if (metaRank !== null || enemyRank !== null) {
          rank = Math.round((effEnemy * 0.7 + effMeta * 0.3) * 10) / 10;
        }
      }

      const isTop15 = rank !== null && rank <= topN;
      const games = entry?.games || 0;
      const wins = entry?.wins || 0;
      const winRate = entry?.winRate || 0;
      const pickRate = entry?.pickRate || 0;
      const banRate = entry?.banRate || 0;
      const impact = entry?.impact || 0;

      if (rank !== null) {
        sumAllRanks += rank;
        rankCount++;
        if (rank < bestRank) {
          bestRank = rank;
          bestMapIndex = m.mapIndex;
        }
      }

      if (isTop15 && rank !== null) {
        top15Count++;
        sumTop15Ranks += rank;
        const pts = Math.max(0, topN + 1 - rank);
        blendedWeightedPts += pts * w;
        if (metaRank !== null && metaRank <= topN) {
          metaWeightedPts += (topN + 1 - metaRank) * w;
        }
        if (m.mapIndex <= 1) earlyMetaPts += pts;
        else lateMetaPts += pts;
      }
      if (games > 0) activeMapsCount++;

      sumPickRate += pickRate;
      sumBanRate += banRate;
      totalGames += games;
      totalWins += wins;

      perMap.push({
        mapIndex: m.mapIndex,
        mapName: m.name,
        mapId: m.id,
        mode: m.mode,
        weight: w,
        rank,
        metaRank,
        enemyRank,
        isTop15,
        games,
        wins,
        winRate,
        pickRate,
        banRate,
        impact,
        localPicks: lPicks,
        localWinRate: lWR,
        enemyPicks: ePicks,
        enemyWinRate: eWR,
      });
    }

    // Qualification filter: >=2 maps in Top 15 (using blended 70/30 rank when opponent is set)
    const qualifiesByPos = validMaps.length >= 2 ? top15Count >= 2 : top15Count >= 1;
    const qualifiesByEnemy =
      useOpponentWeighting && (enemyMapsPlayed >= 2 || enemyTotalPicks >= 3);

    if (!qualifiesByPos && !qualifiesByEnemy) continue;

    // Average position (70/30 blended when opponent selected, 100% meta otherwise)
    const avgPos =
      top15Count > 0
        ? Math.round((sumTop15Ranks / top15Count) * 10) / 10
        : rankCount > 0
        ? Math.round((sumAllRanks / rankCount) * 10) / 10
        : 99;

    // Weighted ranking score driven by 70/30 blended positions & map order weights
    // Local team has ZERO effect on weightedSortScore!
    const weightedSortScore = (blendedWeightedPts / maxMetaWeightedPts) * 100 + top15Count * 4;

    const avgPickRate = sumPickRate / validMaps.length;
    const avgBanRate = sumBanRate / validMaps.length;
    const avgWinRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;

    // Strategic Hard Fearless badge (map-specific, selective, mutually exclusive — ONLY when Local Team is selected):
    // 1. SAVE M{k}: Local team has a clear comfort pick on a later map M{k} (k >= 2, >=2 picks & >=55% WR),
    //    does NOT play it on earlier maps (0 picks before M{k}), AND it's actually at risk earlier (Top 12 meta or enemy plays it before M{k}).
    // 2. BURN M{j}: Brawler is ACTUALLY viable on an earlier map M{j} (Top 10 meta on M{j} or local/enemy played it on M{j}),
    //    AND opponent clearly dominates with it on a later map M{k} (k > j, >=2 enemy picks & >=50% WR),
    //    while Local does NOT rely on it on M{k} (0 local picks or <45% WR on M{k}).
    let actionBadge: SeriesActionBadge | null = null;

    if (hasLocal && perMap.length >= 2) {
      // Evaluate SAVE candidate: best later map (M2..M5) where Local is strong & never plays it earlier
      let bestSave: { map: PerMapBrawlerSnapshot; score: number } | null = null;
      for (const pm of perMap) {
        if (pm.mapIndex === 0) continue; // Can't "save" for M1
        if (pm.localPicks < 2 || (pm.localWinRate ?? 0) < 55) continue;

        const earlierMaps = perMap.filter((e) => e.mapIndex < pm.mapIndex);
        const localPlaysEarlier = earlierMaps.some((e) => e.localPicks > 0);
        if (localPlaysEarlier) continue; // If you already play it earlier, no point saying SAVE!

        // Must be at real risk of being picked/burned earlier
        const atRiskEarlier = earlierMaps.some(
          (e) => (e.metaRank !== null && e.metaRank <= 12) || e.enemyPicks >= 1
        );
        if (!atRiskEarlier) continue;

        // Only save if opponent doesn't rely on it even more on this exact map
        if (useOpponentWeighting && pm.enemyPicks > pm.localPicks && (pm.enemyWinRate ?? 0) >= 55) {
          continue;
        }

        const sc = pm.localPicks * ((pm.localWinRate ?? 55) / 50);
        if (!bestSave || sc > bestSave.score) {
          bestSave = { map: pm, score: sc };
        }
      }

      // Evaluate BURN candidate: specific early map where brawler IS actually viable (Top 10 meta or played there)
      // + specific later map where opponent dominates with it & Local does not rely on it
      let bestBurn: {
        burnMap: PerMapBrawlerSnapshot;
        threatMap: PerMapBrawlerSnapshot;
        score: number;
      } | null = null;

      if (useOpponentWeighting) {
        for (const earlyM of perMap) {
          if (earlyM.mapIndex > 2) continue; // Only burn on M1, M2, or M3 (before a later map)
          const viableOnEarly =
            (earlyM.metaRank !== null && earlyM.metaRank <= 10) ||
            earlyM.localPicks >= 1 ||
            earlyM.enemyPicks >= 1;
          if (!viableOnEarly) continue;

          for (const lateM of perMap) {
            if (lateM.mapIndex <= earlyM.mapIndex) continue;
            if (lateM.enemyPicks < 2 || (lateM.enemyWinRate ?? 0) < 50) continue;
            // Don't tell user to burn a brawler that is their own strong comfort on that late map
            if (lateM.localPicks >= 2 && (lateM.localWinRate ?? 0) >= 50) continue;

            const sc = lateM.enemyPicks * ((lateM.enemyWinRate ?? 50) / 50);
            if (!bestBurn || sc > bestBurn.score) {
              bestBurn = { burnMap: earlyM, threatMap: lateM, score: sc };
            }
          }
        }
      }

      // Pick whichever is clearly more important (mutually exclusive)
      if (bestSave && (!bestBurn || bestSave.score >= bestBurn.score * 1.25)) {
        const mNum = bestSave.map.mapIndex + 1;
        actionBadge = {
          type: "save",
          targetMapIndex: bestSave.map.mapIndex,
          reasonEn: `Save for M${mNum} (${bestSave.map.mapName}): your team has ${bestSave.map.localPicks}G · ${(bestSave.map.localWinRate ?? 0).toFixed(0)}% WR there`,
          reasonJa: `M${mNum}（${bestSave.map.mapName}）向けに温存：自チーム ${bestSave.map.localPicks}試合・勝率 ${(bestSave.map.localWinRate ?? 0).toFixed(0)}%`,
        };
      } else if (bestBurn && (!bestSave || bestBurn.score >= bestSave.score * 1.25)) {
        const bNum = bestBurn.burnMap.mapIndex + 1;
        const tNum = bestBurn.threatMap.mapIndex + 1;
        actionBadge = {
          type: "burn",
          targetMapIndex: bestBurn.burnMap.mapIndex,
          reasonEn: `Viable on M${bNum} (${bestBurn.burnMap.mapName}) — burn to deny opponent on M${tNum} (${bestBurn.threatMap.mapName}: ${bestBurn.threatMap.enemyPicks}G · ${(bestBurn.threatMap.enemyWinRate ?? 0).toFixed(0)}% WR)`,
          reasonJa: `M${bNum}（${bestBurn.burnMap.mapName}）で消費推奨 — 相手のM${tNum}（${bestBurn.threatMap.mapName}：${bestBurn.threatMap.enemyPicks}試合・勝率${(bestBurn.threatMap.enemyWinRate ?? 0).toFixed(0)}%）を潰せる`,
        };
      }
    }

    scored.push({
      brawlerId,
      brawlerName,
      avgPos,
      weightedSortScore,
      top15Count,
      activeMapsCount,
      avgPickRate,
      avgWinRate,
      avgBanRate,
      totalGames,
      localTotalPicks,
      enemyTotalPicks,
      actionBadge,
      bestMapIndex,
      perMap,
    });
  }

  scored.sort((a, b) => {
    if (b.weightedSortScore !== a.weightedSortScore) {
      return b.weightedSortScore - a.weightedSortScore;
    }
    if (a.avgPos !== b.avgPos) return a.avgPos - b.avgPos;
    return b.totalGames - a.totalGames;
  });

  return {
    brawlers: scored.slice(0, 20),
    totalMapsEvaluated: validMaps.length,
  };
}

function sortByImpact(list: MatchupStats[], limit = 10): MatchupStats[] {
  return [...list]
    .sort((a, b) => {
      const impA = a.winRate * Math.pow(a.games, 0.7);
      const impB = b.winRate * Math.pow(b.games, 0.7);
      if (impB !== impA) return impB - impA;
      if (b.games !== a.games) return b.games - a.games;
      return b.winRate - a.winRate;
    })
    .slice(0, limit);
}

/**
 * Carga el detalle de un brawler usando EXACTAMENTE la misma lógica que /brawlers/analytics:
 * - Best With, Best Against, Best Bans
 */
export async function fetchSeriesBrawlerDetail(params: {
  brawlerId: number;
  brawlerName: string;
  mapName: string; // specific map or "all"
  region: string;
  days: number;
  startDate?: string;
  endDate?: string;
  decisiveOnly: boolean;
}): Promise<SeriesBrawlerDetail> {
  const mapParam = params.mapName || "all";

  const [stats, bans] = await Promise.all([
    calculateBrawlerStats({
      brawlerIds: [params.brawlerId],
      brawlerNames: [params.brawlerName],
      mapName: mapParam,
      days: params.days,
      startDate: params.startDate,
      endDate: params.endDate,
      region: params.region,
      decisiveOnly: params.decisiveOnly,
    }),
    getBestBansWithBrawler(
      {
        brawlerId: params.brawlerId,
        mapName: mapParam,
        days: params.days,
        startDate: params.startDate,
        endDate: params.endDate,
        region: params.region,
        decisiveOnly: params.decisiveOnly,
      },
      15
    ),
  ]);

  return {
    brawlerId: params.brawlerId,
    brawlerName: params.brawlerName,
    scopeMapName: mapParam,
    totalGames: stats.overall.totalGames,
    winRate: stats.overall.winRate,
    bestWith: sortByImpact(stats.with || [], 10),
    bestAgainst: sortByImpact(stats.against || [], 10),
    bestBans: sortByImpact(bans || [], 10),
  };
}
