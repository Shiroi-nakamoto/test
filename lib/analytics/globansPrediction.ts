import { Team } from '@/lib/teams';
import { fetchRawTeamRows, normTag, resolveOurSide, sidePicks } from './teamDeepDive';
import { getAllBrawlers } from '@/lib/brawlers';
import { getAvailableMaps } from './calculations';
import { getMapBrawlerAnalytics } from './mapAnalytics';

export interface GlobansPredictionResult {
  brawlerId: number;
  brawlerName: string;
  score: number;
  localPicks: number;
  localPickRate: number;
  opponentOwnPicks: number;
  opponentOwnPickRate: number;
  opponentAgainstPicks: number;
  opponentAgainstPickRate: number;
  regionPickRate: number;
  reason: string;
}

export async function calculateGlobansPrediction(
  localTeam: Team | null,
  opponentTeam: Team | null,
  region: string,
  mapNames: string[],
  timeParams: { days?: number, startDate?: string, endDate?: string } = { days: 30 }
): Promise<GlobansPredictionResult[]> {
  if (!localTeam || !opponentTeam) return [];

  const brawlers = getAllBrawlers();

  // Helper to fetch data
  const localTags = localTeam.players.map(p => p.TAG);
  const oppTags = opponentTeam.players.map(p => p.TAG);

  // If mapNames includes "ALL" or is empty, we don't filter by map. Otherwise we filter by map.
  let localRows: any[] = [];
  let oppRows: any[] = [];
  const regionBrawlerStatsMap = new Map<number, { pickRate: number }>();

  const useAllMaps = mapNames.length === 0 || mapNames.some(m => m.toLowerCase() === 'all');
  
  if (useAllMaps) {
      const [lRows, oRows, regionStats] = await Promise.all([
          fetchRawTeamRows({ playerTags: localTags, ...timeParams }),
          fetchRawTeamRows({ playerTags: oppTags, ...timeParams }),
          getMapBrawlerAnalytics({ mapName: 'all', region, ...timeParams, days: timeParams.days ?? 30 }),
      ]);
      localRows = lRows;
      oppRows = oRows;
      for (const st of regionStats) {
          regionBrawlerStatsMap.set(st.brawlerId, { pickRate: st.pickRate });
      }
  } else {
      // Fetch all selected maps in parallel and combine
      let totalRegionMatches = 0;
      const brawlerGamesMap = new Map<number, number>();

      const perMapResults = await Promise.all(
          mapNames.map(async (mapName) => {
              const [lRows, oRows, mapRegionStats] = await Promise.all([
                  fetchRawTeamRows({ playerTags: localTags, mapName, ...timeParams }),
                  fetchRawTeamRows({ playerTags: oppTags, mapName, ...timeParams }),
                  getMapBrawlerAnalytics({ mapName, region, ...timeParams, days: timeParams.days ?? 30 }),
              ]);
              return { lRows, oRows, mapRegionStats };
          })
      );

      for (const { lRows, oRows, mapRegionStats } of perMapResults) {
          localRows = localRows.concat(lRows);
          oppRows = oppRows.concat(oRows);
          
          if (mapRegionStats.length > 0) {
              const mapMatches = mapRegionStats[0].totalMapMatches || 0;
              totalRegionMatches += mapMatches;
              for (const st of mapRegionStats) {
                  brawlerGamesMap.set(st.brawlerId, (brawlerGamesMap.get(st.brawlerId) || 0) + st.games);
              }
          }
      }

      for (const [id, games] of brawlerGamesMap.entries()) {
           const pRate = totalRegionMatches > 0 ? (games / totalRegionMatches) * 100 : 0;
           regionBrawlerStatsMap.set(id, { pickRate: pRate });
      }
  }

  // 1. Analyze Local Team: What they play the most
  let localTotalGames = 0;
  const localPicksMap = new Map<number, number>();

  for (const row of localRows) {
      const side = resolveOurSide(row, localTags.map(normTag));
      if (!side) continue;
      localTotalGames++;
      const picks = sidePicks(row, side);
      for (const pick of picks) {
          if (pick.id) {
              localPicksMap.set(pick.id, (localPicksMap.get(pick.id) || 0) + 1);
          }
      }
  }

  // 2. Analyze Opponent Team: What is played AGAINST them AND what they play
  let oppTotalGames = 0;
  const oppAgainstPicksMap = new Map<number, number>();
  const oppOwnPicksMap = new Map<number, number>();

  for (const row of oppRows) {
      const side = resolveOurSide(row, oppTags.map(normTag));
      if (!side) continue;
      oppTotalGames++;
      const oppSide = side === 'team1' ? 'team2' : 'team1';
      const againstPicks = sidePicks(row, oppSide);
      for (const pick of againstPicks) {
          if (pick.id) {
              oppAgainstPicksMap.set(pick.id, (oppAgainstPicksMap.get(pick.id) || 0) + 1);
          }
      }
      const ownPicks = sidePicks(row, side);
      for (const pick of ownPicks) {
          if (pick.id) {
              oppOwnPicksMap.set(pick.id, (oppOwnPicksMap.get(pick.id) || 0) + 1);
          }
      }
  }

  // Calculate scores
  const results: GlobansPredictionResult[] = [];

  for (const brawler of brawlers) {
      const lPicks = localPicksMap.get(brawler.id) || 0;
      const lPickRate = localTotalGames > 0 ? lPicks / localTotalGames : 0;

      const oAgainstPicks = oppAgainstPicksMap.get(brawler.id) || 0;
      const oAgainstPickRate = oppTotalGames > 0 ? oAgainstPicks / oppTotalGames : 0;
      
      const oOwnPicks = oppOwnPicksMap.get(brawler.id) || 0;
      const oOwnPickRate = oppTotalGames > 0 ? oOwnPicks / oppTotalGames : 0;
      
      const rStats = regionBrawlerStatsMap.get(brawler.id);
      const rPickRate = rStats ? rStats.pickRate / 100 : 0; // 0 to 1

      // Logic: 
      let score = 0;
      let reason = "";

      const localWeight = lPickRate * 100; // 0 to 100
      const oppBanWeight = Math.max(0, 20 - (oAgainstPickRate * 100)) * 2; // If they face it 0%, weight is 40.
      const regionMetaWeight = rPickRate * 150; // VERY high weight for meta. A 30% pick rate gives 45 points.

      score = localWeight + oppBanWeight + regionMetaWeight;

      // Penalize slightly if the opponent themselves play it (they wouldn't ban their own brawler ideally)
      if (oOwnPickRate > 0.05) {
          score -= (oOwnPickRate * 50); // Small penalty, internal factor
      }

      if (rPickRate > 0.15 && oAgainstPickRate < 0.05) {
          reason = "Top Meta + Opponent rarely faces";
      } else if (lPickRate > 0.15 && oAgainstPickRate < 0.05) {
          reason = "Local plays often + Opponent rarely faces";
      } else if (rPickRate > 0.20) {
          reason = "Top Meta in Region";
      } else if (oAgainstPickRate === 0) {
          reason = "Opponent never faces this";
      } else if (lPickRate > 0.20) {
          reason = "High Local Pick Rate";
      } else {
          reason = "Standard calculation";
      }

      // Penalize heavily if it's not meta AND local team doesn't play it
      if (lPicks === 0 && rPickRate < 0.05) {
          score *= 0.1; 
          reason = "Not Meta & Local doesn't play";
      }

      results.push({
          brawlerId: brawler.id,
          brawlerName: brawler.name,
          score,
          localPicks: lPicks,
          localPickRate: lPickRate * 100,
          opponentOwnPicks: oOwnPicks,
          opponentOwnPickRate: oOwnPickRate * 100,
          opponentAgainstPicks: oAgainstPicks,
          opponentAgainstPickRate: oAgainstPickRate * 100,
          regionPickRate: rPickRate * 100,
          reason
      });
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score);

  return results.slice(0, 12);
}

// update v1.1
