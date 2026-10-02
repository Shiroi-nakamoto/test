// lib/analytics/draftAssistant.ts

import { Team } from "@/lib/teams";
import { getAllBrawlers } from "@/lib/brawlers";
import { supabase } from "@/lib/supabaseClient";
import { matchBelongsToRegion } from "./mapAnalytics";
import {
  fetchRawTeamRows,
  normTag,
  resolveOurSide,
  sidePicks,
} from "./teamDeepDive";

export interface DraftAssistantParams {
  localTeam: Team | null;
  opponentTeam: Team | null;
  region: string;
  mapName: string;
  timeParams: {
    days?: number;
    startDate?: string;
    endDate?: string;
  };
  localBans: (number | null)[];
  globalBans: (number | null)[];
  enemyBans: (number | null)[];
  localPicks: (number | null)[];
  enemyPicks: (number | null)[];
}

export interface DraftRecommendation {
  rank: number;
  brawlerId: number;
  brawlerName: string;
  aiScore: number;
  pickRate: number;
  mapWinRate: number;
  reason: string;
  synergyScore: number;
  counterScore: number;
  comfortScore: number;
}

export async function calculateDraftRecommendations(
  params: DraftAssistantParams
): Promise<{
  recommendations: DraftRecommendation[];
  totalAnalyzed: number;
}> {
  const allBrawlers = getAllBrawlers();

  // 1. Gather all active bans & picks to exclude
  const excludedIds = new Set<number>();
  const addIds = (arr: (number | null)[]) => {
    arr.forEach((id) => {
      if (id !== null && id > 0) excludedIds.add(id);
    });
  };

  addIds(params.localBans);
  addIds(params.globalBans);
  addIds(params.enemyBans);
  addIds(params.localPicks);
  addIds(params.enemyPicks);

  // Filter available candidate brawlers
  const availableBrawlers = allBrawlers.filter((b) => !excludedIds.has(b.id));

  // 2. Query Raw Matches for Map & Region
  const fetchMatchesForDays = async (daysLimit: number) => {
    let q = supabase
      .from("DATABS")
      .select(
        "team1_player1_brawler_id, team1_player1_brawler, team1_player2_brawler_id, team1_player2_brawler, team1_player3_brawler_id, team1_player3_brawler, team2_player1_brawler_id, team2_player2_brawler_id, team2_player3_brawler_id, team2_player1_brawler, team2_player2_brawler, team2_player3_brawler, result_team1, date, average_region_team1, average_region_team2"
      )
      .in("type", ["scrim", "tournament"])
      .order("date", { ascending: false })
      .limit(4000);

    if (params.mapName && params.mapName.toLowerCase() !== "all") {
      q = q.eq("map", params.mapName);
    }

    if (params.timeParams.startDate || params.timeParams.endDate) {
      if (params.timeParams.startDate)
        q = q.gte("date", params.timeParams.startDate);
      if (params.timeParams.endDate)
        q = q.lte("date", params.timeParams.endDate);
    } else {
      if (daysLimit > 0) {
        const d = new Date();
        d.setDate(d.getDate() - daysLimit);
        q = q.gte("date", d.toISOString().split("T")[0]);
      }
    }

    const { data } = await q;
    let res = data || [];

    if (params.region && params.region.toUpperCase() !== "ALL") {
      res = res.filter((m) => matchBelongsToRegion(m, params.region));
    }
    return res;
  };

  const requestedDays = Number(params.timeParams.days ?? 30);
  let matches = await fetchMatchesForDays(requestedDays);

  // Fallback: If total map matches is too small (< 15) and user asked for 7D, expand to 30D for a reliable sample size
  if (
    matches.length < 15 &&
    requestedDays === 7 &&
    !params.timeParams.startDate
  ) {
    const fallbackMatches = await fetchMatchesForDays(30);
    if (fallbackMatches.length > matches.length) {
      matches = fallbackMatches;
    }
  }

  const totalMatchesCount = matches.length;

  // 3. Build Analytics Matrices
  const brawlerGamesMap = new Map<number, { name: string; games: number; wins: number }>();
  const pairStatsMap = new Map<string, { games: number; wins: number }>();
  const matchupVsMap = new Map<string, { games: number; wins: number }>();

  matches.forEach((m) => {
    const t1Won = m.result_team1 === "victory";

    const t1 = [
      { id: parseInt(m.team1_player1_brawler_id), name: m.team1_player1_brawler },
      { id: parseInt(m.team1_player2_brawler_id), name: m.team1_player2_brawler },
      { id: parseInt(m.team1_player3_brawler_id), name: m.team1_player3_brawler },
    ].filter((b) => !isNaN(b.id) && b.id > 0);

    const t2 = [
      { id: parseInt(m.team2_player1_brawler_id), name: m.team2_player1_brawler },
      { id: parseInt(m.team2_player2_brawler_id), name: m.team2_player2_brawler },
      { id: parseInt(m.team2_player3_brawler_id), name: m.team2_player3_brawler },
    ].filter((b) => !isNaN(b.id) && b.id > 0);

    // Record individual stats
    t1.forEach((b) => {
      if (!brawlerGamesMap.has(b.id))
        brawlerGamesMap.set(b.id, { name: b.name, games: 0, wins: 0 });
      const st = brawlerGamesMap.get(b.id)!;
      st.games++;
      if (t1Won) st.wins++;
    });

    t2.forEach((b) => {
      if (!brawlerGamesMap.has(b.id))
        brawlerGamesMap.set(b.id, { name: b.name, games: 0, wins: 0 });
      const st = brawlerGamesMap.get(b.id)!;
      st.games++;
      if (!t1Won) st.wins++;
    });

    // Record team 1 pairs
    for (let i = 0; i < t1.length; i++) {
      for (let j = i + 1; j < t1.length; j++) {
        const k1 = `${t1[i].id}-${t1[j].id}`;
        const k2 = `${t1[j].id}-${t1[i].id}`;
        [k1, k2].forEach((k) => {
          if (!pairStatsMap.has(k)) pairStatsMap.set(k, { games: 0, wins: 0 });
          const pst = pairStatsMap.get(k)!;
          pst.games++;
          if (t1Won) pst.wins++;
        });
      }
    }

    // Record team 2 pairs
    for (let i = 0; i < t2.length; i++) {
      for (let j = i + 1; j < t2.length; j++) {
        const k1 = `${t2[i].id}-${t2[j].id}`;
        const k2 = `${t2[j].id}-${t2[i].id}`;
        [k1, k2].forEach((k) => {
          if (!pairStatsMap.has(k)) pairStatsMap.set(k, { games: 0, wins: 0 });
          const pst = pairStatsMap.get(k)!;
          pst.games++;
          if (!t1Won) pst.wins++;
        });
      }
    }

    // Record Face-to-Face Matchups
    t1.forEach((b1) => {
      t2.forEach((b2) => {
        const k1 = `${b1.id}-${b2.id}`;
        if (!matchupVsMap.has(k1)) matchupVsMap.set(k1, { games: 0, wins: 0 });
        const st1 = matchupVsMap.get(k1)!;
        st1.games++;
        if (t1Won) st1.wins++;

        const k2 = `${b2.id}-${b1.id}`;
        if (!matchupVsMap.has(k2)) matchupVsMap.set(k2, { games: 0, wins: 0 });
        const st2 = matchupVsMap.get(k2)!;
        st2.games++;
        if (!t1Won) st2.wins++;
      });
    });
  });

  // 4. Fetch Local Team History
  const localPicksCountMap = new Map<number, number>();
  const localWinsCountMap = new Map<number, number>();

  if (params.localTeam && params.localTeam.players.length > 0) {
    const localTags = params.localTeam.players.map((p) => p.TAG);
    const localRows = await fetchRawTeamRows({
      playerTags: localTags,
      mapName: params.mapName !== "all" ? params.mapName : undefined,
      ...params.timeParams,
    });

    for (const row of localRows) {
      const side = resolveOurSide(row, localTags.map(normTag));
      if (!side) continue;
      const picks = sidePicks(row, side);
      const won =
        (side === "team1" && row.result_team1 === "victory") ||
        (side === "team2" && row.result_team2 === "victory");

      for (const pick of picks) {
        if (pick.id) {
          localPicksCountMap.set(
            pick.id,
            (localPicksCountMap.get(pick.id) || 0) + 1
          );
          if (won) {
            localWinsCountMap.set(
              pick.id,
              (localWinsCountMap.get(pick.id) || 0) + 1
            );
          }
        }
      }
    }
  }

  // Active Picks on board
  const activeLocalPicks = params.localPicks.filter(
    (id): id is number => id !== null && id > 0
  );
  const activeEnemyPicks = params.enemyPicks.filter(
    (id): id is number => id !== null && id > 0
  );

  // Calculate scores for each candidate brawler
  const candidates: DraftRecommendation[] = [];

  for (const brawler of availableBrawlers) {
    const bStat = brawlerGamesMap.get(brawler.id);
    const games = bStat ? bStat.games : 0;
    const wins = bStat ? bStat.wins : 0;
    const mapWinRate = games > 0 ? (wins / games) * 100 : 50;
    const pickRate =
      totalMatchesCount > 0 ? (games / totalMatchesCount) * 100 : 0;

    // =========================================================================
    // STATISTICAL CONFIDENCE WEIGHTING
    // Minimum 8-10 games required for 100% confidence in Pick Rate score.
    // Small sample sizes (e.g. 4 games out of 9 matches) are scaled down!
    // =========================================================================
    const sampleConfidence = Math.min(1.0, games / 10.0);

    let metaScore = 0;
    if (games < 3 || pickRate < 3.0) {
      metaScore = -40; // Heavy penalty: low game count or tiny PR is NOT top meta
    } else if (pickRate < 8.0) {
      metaScore = (pickRate - 3.0) * 3 * sampleConfidence; // Scaled by confidence
    } else if (pickRate < 15.0) {
      metaScore = (15 + (pickRate - 8.0) * 2.5) * sampleConfidence;
    } else {
      metaScore = (32.5 + Math.min(25, (pickRate - 15.0) * 1.2)) * sampleConfidence;
    }

    // --- Factor 2: Face-to-Face Counter Score vs Enemy Picks ---
    let counterScore = 0;
    let totalVsGames = 0;
    let totalVsWins = 0;
    let enemyCount = 0;

    if (activeEnemyPicks.length > 0) {
      for (const enemyId of activeEnemyPicks) {
        const k = `${brawler.id}-${enemyId}`;
        const vsStat = matchupVsMap.get(k);
        if (vsStat && vsStat.games > 0) {
          totalVsGames += vsStat.games;
          totalVsWins += vsStat.wins;
          enemyCount++;
        }
      }

      if (enemyCount > 0 && totalVsGames > 0) {
        const vsWR = (totalVsWins / totalVsGames) * 100;
        const vsConfidence = Math.min(1.0, totalVsGames / 5.0);
        if (vsWR >= 52) {
          counterScore = ((vsWR - 50) * 1.4 + 6) * vsConfidence;
        } else if (vsWR <= 46) {
          counterScore = (vsWR - 50) * 1.5 * vsConfidence;
        }
      }
    }

    const faceToFaceWR =
      totalVsGames > 0 ? (totalVsWins / totalVsGames) * 100 : 0;

    // --- Factor 3: Synergy Score with Local Picks ---
    let synergyScore = 0;
    let totalPairGames = 0;
    let totalPairWins = 0;
    let localCount = 0;

    if (activeLocalPicks.length > 0) {
      for (const pickId of activeLocalPicks) {
        const k = `${brawler.id}-${pickId}`;
        const pStat = pairStatsMap.get(k);
        if (pStat && pStat.games > 0) {
          totalPairGames += pStat.games;
          totalPairWins += pStat.wins;
          localCount++;
        }
      }

      if (localCount > 0 && totalPairGames > 0) {
        const pairWR = (totalPairWins / totalPairGames) * 100;
        const pairConfidence = Math.min(1.0, totalPairGames / 4.0);
        if (pairWR >= 52) {
          synergyScore = ((pairWR - 50) * 1.2 + 5) * pairConfidence;
        } else if (pairWR <= 45) {
          synergyScore = (pairWR - 50) * 1.0 * pairConfidence;
        }
      }
    }

    const pairWR =
      totalPairGames > 0 ? (totalPairWins / totalPairGames) * 100 : 0;

    // --- Factor 4: Local Team Comfort ---
    const localPicks = localPicksCountMap.get(brawler.id) || 0;
    const localWins = localWinsCountMap.get(brawler.id) || 0;
    const localWR = localPicks > 0 ? (localWins / localPicks) * 100 : 0;

    let comfortScore = 0;
    if (localPicks > 0) {
      const usagePts = Math.min(18, localPicks * 3);
      const wrPts = localWR >= 50 ? (localWR - 50) * 0.3 : (localWR - 50) * 0.4;
      comfortScore = Math.max(0, usagePts + wrPts);
    }

    // Combine Final Score
    const rawScore =
      30 + metaScore + comfortScore + synergyScore + counterScore;
    const aiScore = Number(
      Math.min(99.0, Math.max(10.0, rawScore)).toFixed(1)
    );

    // =========================================================================
    // DYNAMIC REASON GENERATION (REQUIRE MINIMUM 8 GAMES FOR "TOP TIER META")
    // =========================================================================
    let reason = "";
    if (counterScore >= 6 && faceToFaceWR >= 54) {
      reason = `Effective counter against enemy draft picks (${faceToFaceWR.toFixed(
        1
      )}% WR vs enemy picks).`;
    } else if (synergyScore >= 6 && pairWR >= 53) {
      reason = `Great synergy with your current draft picks (${pairWR.toFixed(
        1
      )}% WR over ${totalPairGames} matches).`;
    } else if (comfortScore >= 6 && localPicks >= 2) {
      reason = `High comfort pick for your team (${localWR.toFixed(
        1
      )}% WR over ${localPicks} games).`;
    } else if (pickRate >= 12 && games >= 8) {
      // Require at least 8 games on the map to claim Top Tier Meta
      reason = `Top tier meta pick on this map (${pickRate.toFixed(
        1
      )}% Pick Rate, ${games} matches).`;
    } else if (pickRate >= 5 && games >= 5) {
      reason = `Solid competitive meta pick on this map (${pickRate.toFixed(
        1
      )}% Pick Rate, ${games} matches).`;
    } else if (games >= 3) {
      reason = `Situational pick on this map (${games} matches).`;
    } else {
      reason = `Balanced pick matching current draft composition.`;
    }

    candidates.push({
      rank: 0,
      brawlerId: brawler.id,
      brawlerName: brawler.name,
      aiScore,
      pickRate: Number(pickRate.toFixed(1)),
      mapWinRate: Number(mapWinRate.toFixed(1)),
      reason,
      synergyScore,
      counterScore,
      comfortScore,
    });
  }

  // Filter out candidates with very low scores (< 25)
  const metaCandidates = candidates.filter((c) => c.aiScore >= 25);

  // Sort strictly by AI Score descending
  metaCandidates.sort((a, b) => b.aiScore - a.aiScore);

  // Assign ranks
  metaCandidates.forEach((c, idx) => {
    c.rank = idx + 1;
  });

  return {
    recommendations: metaCandidates,
    totalAnalyzed: availableBrawlers.length,
  };
}

// update v1.1
