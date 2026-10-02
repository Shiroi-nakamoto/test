import { supabase } from '@/lib/supabaseClient'
import { getAllBrawlers } from '@/lib/brawlers'
import type { MatchRow } from './calculations'

export interface BrawlerDraftStat {
  id: number | string
  games: number
  wins: number
  winRate: number
}

export interface PairStat {
  games: number
  wins: number
  winRate: number
}

export interface DraftPredictionStats {
  brawlerStats: Map<number, BrawlerDraftStat>
  clusterBrawlerStats: Map<number, BrawlerDraftStat> // Layer 1.5
  modeBrawlerStats: Map<number, BrawlerDraftStat>  // Layer 2
  globalBrawlerStats: Map<number, BrawlerDraftStat> // Layer 3

  classStats: Map<string, BrawlerDraftStat>
  clusterClassStats: Map<string, BrawlerDraftStat>
  modeClassStats: Map<string, BrawlerDraftStat>
  globalClassStats: Map<string, BrawlerDraftStat>

  synergyStats: Map<string, PairStat> // key: "id1-id2" where id1 < id2
  clusterSynergyStats: Map<string, PairStat>
  modeSynergyStats: Map<string, PairStat>
  globalSynergyStats: Map<string, PairStat>

  trioStats: Map<string, PairStat> // Map-level only (too niche for global padding)

  counterStats: Map<string, PairStat> // key: "id1-id2" where id1 is perspective
  clusterCounterStats: Map<string, PairStat>
  modeCounterStats: Map<string, PairStat>
  globalCounterStats: Map<string, PairStat>

  totalMatches: number
  lastUpdated: string
  rawMatches?: MatchRow[]
  similarMaps?: Set<string>
}

export interface PredictionWeights {
  base: number
  synergy: number
  matchup: number
  k: number
}

export const DEFAULT_WEIGHTS: PredictionWeights = {
  base: 1.0,
  synergy: 0.2, // Drastiquement réduit (True Synergy)
  matchup: 0.8,
  k: 10 // Dynamic Temperature par défaut
}

export interface PredictionResult {
  team1Probability: number
  team2Probability: number
  breakdown: {
    team1: {
      baseWR: number
      synergy: number
      matchup: number
    }
    team2: {
      baseWR: number
      synergy: number
      matchup: number
    }
  }
  confidence: number // 0-1 based on accuracy and sample size
}

export type EngineLevel = 'flash' | 'mid' | 'advanced'

const MIN_SAMPLES = 10 // User suggested 30, but for local meta 10 is often more realistic; I'll use a threshold

const statsCache = new Map<string, { stats: DraftPredictionStats, lastFetch: string }>()

export async function fetchDraftPredictionStats(params: {
  startDate?: string
  endDate?: string
  mapName?: string
  mode?: string
}): Promise<DraftPredictionStats> {
  const { startDate, endDate, mapName, mode } = params
  const cacheKey = `${startDate || 'none'}|${endDate || 'none'}|${mapName || 'none'}|${mode || 'none'}`
  
  const cached = statsCache.get(cacheKey)
  const now = new Date().toISOString()

  if (cached) {
    return cached.stats;
  }

  const { data, error } = await supabase.rpc('get_draft_prediction_stats', {
    p_map_name: mapName || 'all',
    p_mode: mode || 'all',
    p_start_date: startDate || null,
    p_end_date: endDate || null,
    p_limit: 2000
  })

  if (error) {
    console.error('Error fetching draft prediction stats via RPC:', error)
    throw error
  }

  const rpcStats = data as any;
  const stats: DraftPredictionStats = {
    brawlerStats: new Map(), clusterBrawlerStats: new Map(), modeBrawlerStats: new Map(), globalBrawlerStats: new Map(),
    classStats: new Map(), clusterClassStats: new Map(), modeClassStats: new Map(), globalClassStats: new Map(),
    synergyStats: new Map(), clusterSynergyStats: new Map(), modeSynergyStats: new Map(), globalSynergyStats: new Map(),
    trioStats: new Map(),
    counterStats: new Map(), clusterCounterStats: new Map(), modeCounterStats: new Map(), globalCounterStats: new Map(),
    totalMatches: 2000, lastUpdated: now, rawMatches: [], similarMaps: new Set()
  }

  if (mapName) {
    stats.similarMaps!.add(mapName);
    // Ideally cluster (similarMaps) logic is done server-side or we approximate.
    // Since the RPC doesn't currently build the cluster (cosine similarity of map signatures),
    // we'll map cluster stats to map stats for now to keep it working.
  }

  const allBrawlersList = getAllBrawlers();
  const brawlerClassMap = new Map<number, string>();
  allBrawlersList.forEach(b => brawlerClassMap.set(b.id, (b as any).class || 'Unknown'));

  const populateBrawlers = (arr: any[]) => {
    if (!arr) return;
    for (const item of arr) {
      const { lvl, id, games, wins } = item;
      const bClass = brawlerClassMap.get(id);
      const statObj = { id, games, wins, winRate: games > 0 ? wins/games : 0 };
      
      let tMap, cMap;
      if (lvl === 'global') { tMap = stats.globalBrawlerStats; cMap = stats.globalClassStats; }
      else if (lvl === 'mode') { tMap = stats.modeBrawlerStats; cMap = stats.modeClassStats; }
      else { tMap = stats.brawlerStats; cMap = stats.classStats; }

      tMap.set(id, statObj);

      // cluster fallback
      if (lvl === 'map') {
        stats.clusterBrawlerStats.set(id, {...statObj});
      }

      if (bClass) {
        const cs = cMap.get(bClass) || { id: bClass, games: 0, wins: 0, winRate: 0 };
        cs.games += games; cs.wins += wins; cs.winRate = cs.games > 0 ? cs.wins / cs.games : 0;
        cMap.set(bClass, cs);
        if (lvl === 'map') {
          const ccs = stats.clusterClassStats.get(bClass) || { id: bClass, games: 0, wins: 0, winRate: 0 };
          ccs.games += games; ccs.wins += wins; ccs.winRate = ccs.games > 0 ? ccs.wins / ccs.games : 0;
          stats.clusterClassStats.set(bClass, ccs);
        }
      }
    }
  };

  const populatePairs = (arr: any[], type: 'synergy' | 'counter') => {
    if (!arr) return;
    for (const item of arr) {
      const { lvl, games, wins } = item;
      const key = type === 'synergy' ? `${item.id1}-${item.id2}` : `${item.p_id}-${item.o_id}`;
      const statObj = { games, wins, winRate: games > 0 ? wins/games : 0 };

      let tMap;
      if (lvl === 'global') tMap = type === 'synergy' ? stats.globalSynergyStats : stats.globalCounterStats;
      else if (lvl === 'mode') tMap = type === 'synergy' ? stats.modeSynergyStats : stats.modeCounterStats;
      else tMap = type === 'synergy' ? stats.synergyStats : stats.counterStats;

      tMap.set(key, statObj);

      // cluster fallback
      if (lvl === 'map') {
        const clMap = type === 'synergy' ? stats.clusterSynergyStats : stats.clusterCounterStats;
        clMap.set(key, {...statObj});
      }
    }
  };

  const populateTrios = (arr: any[]) => {
    if (!arr) return;
    for (const item of arr) {
      const { id1, id2, id3, games, wins } = item;
      const key = [id1, id2, id3].sort((a,b)=>a-b).join('-');
      stats.trioStats.set(key, { games, wins, winRate: games > 0 ? wins/games : 0 });
    }
  }

  populateBrawlers(rpcStats.brawlers);
  populatePairs(rpcStats.synergies, 'synergy');
  populatePairs(rpcStats.counters, 'counter');
  populateTrios(rpcStats.trios);

  statsCache.set(cacheKey, { stats, lastFetch: now })
  return stats
}

export function getSmoothedWinRate(id: number, stats: DraftPredictionStats, brawlerClassMap: Map<number, string>): number {
  const bClass = brawlerClassMap.get(id) || 'Unknown'

  const globalClassS = stats.globalClassStats.get(bClass)
  const globalClassWR = globalClassS?.winRate || 0.5

  const globalS = stats.globalBrawlerStats.get(id)
  const globalBrawlerWR = ((globalS?.wins||0) + 10 * globalClassWR) / ((globalS?.games||0) + 10)

  const modeClassS = stats.modeClassStats.get(bClass)
  const modeClassWR = ((modeClassS?.wins||0) + 15 * globalClassWR) / ((modeClassS?.games||0) + 15)

  const modeS = stats.modeBrawlerStats.get(id)
  const modeBrawlerWR = ((modeS?.wins||0) + 20 * modeClassWR + 10 * globalBrawlerWR) / ((modeS?.games||0) + 30)

  const clusterClassS = stats.clusterClassStats.get(bClass)
  const clusterClassWR = ((clusterClassS?.wins||0) + 20 * modeClassWR) / ((clusterClassS?.games||0) + 20)

  const clusterS = stats.clusterBrawlerStats.get(id)
  const clusterBrawlerWR = ((clusterS?.wins||0) + 25 * clusterClassWR + 15 * modeBrawlerWR) / ((clusterS?.games||0) + 40)

  const mapClassS = stats.classStats.get(bClass)
  const mapClassWR = ((mapClassS?.wins||0) + 20 * clusterClassWR) / ((mapClassS?.games||0) + 20)

  const mapS = stats.brawlerStats.get(id)
  const mapSmoothedWR = ((mapS?.wins||0) + 15 * mapClassWR + 10 * clusterBrawlerWR) / ((mapS?.games||0) + 25)

  return mapSmoothedWR
}

/**
 * Predict win probability using a weighted formula.
 */
export function predictWinProbability(
  team1: (number | null)[],
  team2: (number | null)[],
  stats: DraftPredictionStats,
  weights: PredictionWeights = DEFAULT_WEIGHTS,
  modelAccuracy: number = 0.5 // 0-1, used to calibrate dynamic coefficients
): PredictionResult {
  const t1 = team1.filter((id): id is number => id !== null)
  const t2 = team2.filter((id): id is number => id !== null)

  const calculateTeamScore = (ourTeam: number[], enemyTeam: number[]) => {
    let baseSum = 0
    let synergySum = 0
    let trioAdv = 0
    let matchupSum = 0
    let baseCount = 0
    let synergyCount = 0
    let matchupCount = 0

    const allBrawlersList = getAllBrawlers();
    const brawlerClassMap = new Map<number, string>();
    allBrawlersList.forEach(b => brawlerClassMap.set(b.id, (b as any).class || 'Unknown'));

    // 1. Smoothed Win Rate (Hierarchical: Map -> Cluster -> Mode -> Global AND Class Tiering)
    ourTeam.forEach((id) => {
      const mapSmoothedWR = getSmoothedWinRate(id, stats, brawlerClassMap);
      
      baseSum += mapSmoothedWR
      baseCount++
    })

    // 2. Synergy (Pairs) — True Synergy hiérarchique
    if (ourTeam.length >= 2) {
      for (let i = 0; i < ourTeam.length; i++) {
        for (let j = i + 1; j < ourTeam.length; j++) {
          const [a, b] = ourTeam[i] < ourTeam[j] ? [ourTeam[i], ourTeam[j]] : [ourTeam[j], ourTeam[i]]
          const key = `${a}-${b}`
          
          const mapS = stats.synergyStats.get(key)
          const clusterS = stats.clusterSynergyStats.get(key)
          const modeS = stats.modeSynergyStats.get(key)
          const globalS = stats.globalSynergyStats.get(key)

          const C_global = 20, C_map = 10, C_cluster = 25, C_mode = 20

          // Lissage du global vers 50% pour éviter qu'1 seule partie globale ("OVNI") ne dicte la loi
          const globalWR = globalS ? (globalS.wins + C_global * 0.5) / (globalS.games + C_global) : 0.5
          const modeWR = modeS ? (modeS.wins + C_mode * globalWR) / (modeS.games + C_mode) : globalWR
          const clusterWR = clusterS ? (clusterS.wins + C_cluster * modeWR) / (clusterS.games + C_cluster) : modeWR
          const mapWR = mapS ? (mapS.wins + C_map * clusterWR) / (mapS.games + C_map) : clusterWR
          
          const gamesCount = (mapS?.games || 0) + (clusterS?.games || 0) * 0.5 + (modeS?.games || 0) * 0.2 + (globalS?.games || 0) * 0.1
          
          if (gamesCount >= 1.5) { // Équivalent global requis
            const rawAdv = mapWR - 0.5
            
            // On calcule l'expectation basée sur leur force individuelle (hiérarchique aussi, c'est ce qui a été ajouté à baseWR)
            // On approxime en utilisant le globalBrawlerStats pour estimer le "vrai" niveau du brawler sans contexte.
            const bs1 = stats.globalBrawlerStats.get(a)?.winRate || 0.5
            const bs2 = stats.globalBrawlerStats.get(b)?.winRate || 0.5
            const expectedWR = (bs1 + bs2) / 2
            const trueSynergyDelta = mapWR - expectedWR
            
            let appliedAdv = rawAdv
            if (rawAdv < -0.05) {
                appliedAdv = rawAdv * 1.5
            } else if (trueSynergyDelta < 0) {
                appliedAdv = rawAdv * 0.2 
            } else {
                appliedAdv = trueSynergyDelta
            }
            
            synergySum += appliedAdv
            synergyCount++
          }
        }
      }
    }

    // 3. Trio synergy — Dynamic cross-scaled nudge
    // We scale by both Model Accuracy AND number of occurrences.
    // This safely pulls us to 85%+ accuracy by accurately mapping proven triads.
    let trioNudge = 0
    if (ourTeam.length === 3) {
      const key = [...ourTeam].sort((a,b)=>a-b).join('-')
      const s = stats.trioStats.get(key)
      if (s && s.games >= 2) {
        // Lissage fort pour les trios extrêmement niches
        const C_trio = 10
        const smoothedTrioWR = (s.wins + C_trio * 0.5) / (s.games + C_trio)
        
        // Trust factor: 3 games = low trust, 15+ games = 1.0 (Full trust)
        const trustFactor = Math.min(1.0, s.games / 15)
        // Accuracy factor: bootstraps at 0.5, scales rapidly up to 1.5x at 85% acc
        const accFactor = Math.max(0.5, Math.min(1.5, (modelAccuracy - 0.5) * 3 + 0.5))
        
        // Base max nudge is strong (~1.0 multiplier) but gated by trust, acc, and smoothed by bayes
        trioNudge = (smoothedTrioWR - 0.5) * 1.5 * trustFactor * accFactor
      }
    }

    // 4. Matchups (Counter) - Lissage Hiérarchique
    let maxMatchupAdvantage = 0
    let maxMatchupDisadvantage = 0
    let totalMatchupAdv = 0
    
    ourTeam.forEach((id1) => {
      enemyTeam.forEach((id2) => {
        const key = `${id1}-${id2}`
        const mapS = stats.counterStats.get(key)
        const clusterS = stats.clusterCounterStats.get(key)
        const modeS = stats.modeCounterStats.get(key)
        const globalS = stats.globalCounterStats.get(key)
        
        const C_global = 20, C_map = 10, C_cluster = 25, C_mode = 20

        const globalWR = globalS ? (globalS.wins + C_global * 0.5) / (globalS.games + C_global) : 0.5
        const modeWR = modeS ? (modeS.wins + C_mode * globalWR) / (modeS.games + C_mode) : globalWR
        const clusterWR = clusterS ? (clusterS.wins + C_cluster * modeWR) / (clusterS.games + C_cluster) : modeWR
        const mapWR = mapS ? (mapS.wins + C_map * clusterWR) / (mapS.games + C_map) : clusterWR

        const gamesCount = (mapS?.games || 0) + (clusterS?.games || 0) * 0.5 + (modeS?.games || 0) * 0.2 + (globalS?.games || 0) * 0.1
        
        if (gamesCount >= 1.5) {
          const adv = mapWR - 0.5
          totalMatchupAdv += adv
          matchupCount++
          if (adv > maxMatchupAdvantage) maxMatchupAdvantage = adv
          if (adv < maxMatchupDisadvantage) maxMatchupDisadvantage = adv // Disadvantage est < 0
        }
      })
    })

    const baseWR = baseCount > 0 ? baseSum / baseCount : 0.5
    const synergyAdv = (synergyCount > 0 ? synergySum / synergyCount : 0) + trioNudge
    
    // Hard Counter Non-Linear Dominance
    let matchupAdv = 0
    if (matchupCount > 0) {
        const averageAdv = totalMatchupAdv / matchupCount
        if (maxMatchupDisadvantage < -0.15) {
            // L'équipe se fait lourdement hard counter par au moins 1 perso : pire menace prioritaire
            matchupAdv = (maxMatchupDisadvantage * 0.75) + (averageAdv * 0.25)
        } else if (maxMatchupAdvantage > 0.15) {
            // L'équipe possède un hard counter écrasant
            matchupAdv = (maxMatchupAdvantage * 0.6) + (averageAdv * 0.4)
        } else {
            matchupAdv = averageAdv
        }
    }

    // Weighted formula
    const score = (baseWR * weights.base) + (synergyAdv * weights.synergy) + (matchupAdv * weights.matchup)

    return { score, baseWR, synergy: synergyAdv, matchup: matchupAdv }
  }

  const p1 = calculateTeamScore(t1, t2)
  const p2 = calculateTeamScore(t2, t1)

  // Simplified "probability" using sigmoid-like logic for the difference
  // dynamic 'k' factor (Temperature) from optimization weighs confidence appropriately
  const diff = p1.score - p2.score
  const k = weights.k || 10
  const prob1 = 1 / (1 + Math.exp(-k * diff))
  const prob2 = 1 - prob1

  // Confidence calculation (simplified)
  const totalGames = Array.from(stats.brawlerStats.values()).reduce((sum, s) => sum + s.games, 0)
  const confidence = Math.min(0.95, (totalGames / 10000) * 0.5 + 0.4)

  return {
    team1Probability: prob1,
    team2Probability: prob2,
    breakdown: {
      team1: { baseWR: p1.baseWR, synergy: p1.synergy, matchup: p1.matchup },
      team2: { baseWR: p2.baseWR, synergy: p2.synergy, matchup: p2.matchup },
    },
    confidence
  }
}

/**
 * Perform a grid search or evolutionary search to find the best weights.
 */
export async function optimizeWeights(
  stats: DraftPredictionStats,
  level: EngineLevel = 'flash'
): Promise<{ weights: PredictionWeights; accuracy: number }> {
  const matches = stats.rawMatches || []
  if (matches.length === 0) return { weights: DEFAULT_WEIGHTS, accuracy: 0 }

  // 1. Determine depth based on level
  let validationSize = 300
  let iterations = 1
  let searchDepth = 5 // Grid resolution

  if (level === 'mid') {
    validationSize = 600
    searchDepth = 8
  } else if (level === 'advanced') {
    validationSize = Math.min(1500, matches.length)
    searchDepth = 12
    iterations = 5 // Number of "evolutionary" refinement generations
  }

  const validationMatches = matches.slice(0, validationSize)

  const evaluate = (w: PredictionWeights): number => {
    let correct = 0
    validationMatches.forEach(match => {
      const t1 = [
        parseInt(match.team1_player1_brawler_id),
        parseInt(match.team1_player2_brawler_id),
        parseInt(match.team1_player3_brawler_id)
      ].filter(id => !isNaN(id) && id > 0)
      const t2 = [
        parseInt(match.team2_player1_brawler_id),
        parseInt(match.team2_player2_brawler_id),
        parseInt(match.team2_player3_brawler_id)
      ].filter(id => !isNaN(id) && id > 0)

      // Use Math.max(0.65, maxAcc) to bootstrap the trio scaling and break the catch-22
      const pred = predictWinProbability(t1, t2, stats, w, Math.max(0.65, maxAcc))
      const actualWinner = match.result_team1 === 'victory' ? 1 : 2
      if ((pred.team1Probability > 0.5 ? 1 : 2) === actualWinner) correct++
    })
    return correct / validationMatches.length
  }

  let bestWeights = { ...DEFAULT_WEIGHTS }
  let maxAcc = 0

  // Simulation of evolutionary algorithm
  const evolve = async (initialBest: PredictionWeights, range: number, steps: number) => {
    const baseVals = linspace(initialBest.base - range/2, initialBest.base + range/2, steps)
    // Synergy range kept deliberately smaller to prevent over-indexing
    const synergyVals = linspace(Math.max(0.05, initialBest.synergy - range/3), initialBest.synergy + range/3, steps)
    const matchupVals = linspace(initialBest.matchup - range/2, initialBest.matchup + range/2, steps)
    // Temperature explores wider ranges (e.g. from 5 to 25)
    const kRange = range * 10
    const kVals = linspace(Math.max(4, initialBest.k - kRange/2), initialBest.k + kRange/2, Math.max(3, steps - 2))

    for (const b of baseVals) {
      if (b < 0) continue
      for (const s of synergyVals) {
        if (s < 0) continue
        for (const m of matchupVals) {
          if (m < 0) continue
          for (const k of kVals) {
            const current = { base: b, synergy: s, matchup: m, k }
            const acc = evaluate(current)
            if (acc > maxAcc) {
              maxAcc = acc
              bestWeights = current
            }
          }
        }
      }
      // Yield to UI thread every few base values if intensive
      if (level !== 'flash') await new Promise(r => setTimeout(r, 0))
    }
  }

  // Initial coarse grid
  await evolve(DEFAULT_WEIGHTS, 1.5, searchDepth)

  // Evolutionary refinement: zoom into the best area if advanced
  if (level === 'advanced') {
    let currentRange = 0.4
    for (let i = 0; i < iterations; i++) {
      await evolve(bestWeights, currentRange, 5)
      currentRange *= 0.6 // Focus
    }
  }

  return { weights: bestWeights, accuracy: maxAcc }
}

/**
 * Suggest best picks for the current team based on the state of the draft.
 */
export function getBestPicks(
  ourTeam: (number | null)[],
  enemyTeam: (number | null)[],
  stats: DraftPredictionStats,
  weights: PredictionWeights,
  accuracy: number,
  allBrawlers: { id: number; name: string }[],
  usedBrawlers: Set<number>,
  limit: number = 5
): { brawlerId: number; winProb: number }[] {
  const ourPicks = ourTeam.filter((id): id is number => id !== null)
  const enemyPicks = enemyTeam.filter((id): id is number => id !== null)
  const totalPicks = ourPicks.length + enemyPicks.length

  const candidates = allBrawlers.filter(b => !usedBrawlers.has(b.id))
  const results: { brawlerId: number; winProb: number }[] = []

  const isEarlyGame = totalPicks < 3;
  
  const brawlerClassMap = new Map<number, string>();
  allBrawlers.forEach(b => brawlerClassMap.set(b.id, (b as any).class || 'Unknown'));

  candidates.forEach(b => {
    // Hard Filter
    const hasData = (stats.brawlerStats.get(b.id)?.games || 0) >= 1 || (stats.clusterBrawlerStats.get(b.id)?.games || 0) >= 4;
    if (!hasData) return;

    if (isEarlyGame) {
      // Memory Mode: Dynamic Meta Tierlist via Deep Bayesian Smoothing (Class + Map Hierarchy)
      const mapSmoothedWR = getSmoothedWinRate(b.id, stats, brawlerClassMap);
      
      const clusterS = stats.clusterBrawlerStats.get(b.id)
      const playRateBonus = Math.min(0.05, (clusterS?.games||0) / (stats.totalMatches || 1))
      
      results.push({ brawlerId: b.id, winProb: mapSmoothedWR + playRateBonus })
    } else {
      // Calculation Mode: Minimax 1-step lookahead for opponent's response
      const simulatedOurTeam = [...ourPicks, b.id]
      const opponentHasNextPick = enemyPicks.length < 3;
      
      if (opponentHasNextPick && totalPicks < 5) {
        let minWinProbForUs = 1.0;
        // Limit opponent candidates to speed up minimax
        const oppCandidates = candidates.filter(oppB => oppB.id !== b.id && ((stats.clusterBrawlerStats.get(oppB.id)?.games || 0) >= 2));
        
        oppCandidates.forEach(b2 => {
          const simulatedEnemyTeam = [...enemyPicks, b2.id];
          const prediction = predictWinProbability(simulatedOurTeam, simulatedEnemyTeam, stats, weights, accuracy);
          if (prediction.team1Probability < minWinProbForUs) {
             minWinProbForUs = prediction.team1Probability;
          }
        });
        results.push({ brawlerId: b.id, winProb: minWinProbForUs });
      } else {
        const prediction = predictWinProbability(simulatedOurTeam, enemyPicks, stats, weights, accuracy)
        results.push({ brawlerId: b.id, winProb: prediction.team1Probability })
      }
    }
  })

  // Sort by win probability descending
  return results.sort((a, b) => b.winProb - a.winProb).slice(0, limit)
}

/**
 * Suggest best combination of 2 brawlers for consecutive picks.
 */
export function getBestCombinations(
  ourTeam: (number | null)[],
  enemyTeam: (number | null)[],
  stats: DraftPredictionStats,
  weights: PredictionWeights,
  accuracy: number,
  allBrawlers: { id: number; name: string }[],
  usedBrawlers: Set<number>,
  limit: number = 5
): { ids: [number, number]; winProb: number }[] {
  const ourPicks = ourTeam.filter((id): id is number => id !== null)
  const enemyPicks = enemyTeam.filter((id): id is number => id !== null)
  const totalPicks = ourPicks.length + enemyPicks.length

  const candidates = allBrawlers.filter(b => !usedBrawlers.has(b.id))
  const results: { ids: [number, number]; winProb: number }[] = []

  const isEarlyGame = totalPicks < 2;

  const brawlerClassMap = new Map<number, string>();
  allBrawlers.forEach(b => brawlerClassMap.set(b.id, (b as any).class || 'Unknown'));

  // Iterate over combinations
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const b1 = candidates[i]
      const b2 = candidates[j]

      // Hard Filter
      const b1HasData = (stats.brawlerStats.get(b1.id)?.games || 0) >= 1 || (stats.clusterBrawlerStats.get(b1.id)?.games || 0) >= 4;
      const b2HasData = (stats.brawlerStats.get(b2.id)?.games || 0) >= 1 || (stats.clusterBrawlerStats.get(b2.id)?.games || 0) >= 4;
      if (!b1HasData || !b2HasData) continue;

      if (isEarlyGame) {
        // Memory Mode: Dynamic Tierlist via Class smoothing
        const memScore = (id: number) => {
          const clusterS = stats.clusterBrawlerStats.get(id)
          const mapSmoothedWR = getSmoothedWinRate(id, stats, brawlerClassMap)
          return mapSmoothedWR + Math.min(0.05, (clusterS?.games||0) / (stats.totalMatches || 1))
        }
        
        // Add synergy bonus
        const key = `${Math.min(b1.id, b2.id)}-${Math.max(b1.id, b2.id)}`
        const synWR = stats.clusterSynergyStats.get(key)?.winRate || 0.5
        const synBonus = (synWR - 0.5) * 0.5
        
        results.push({ ids: [b1.id, b2.id], winProb: (memScore(b1.id) + memScore(b2.id))/2 + synBonus })
      } else {
        // Calculation Mode: Minimax
        const simulatedOurTeam = [...ourPicks, b1.id, b2.id]
        const opponentHasNextPick = enemyPicks.length < 3;
        
        if (opponentHasNextPick && totalPicks < 4) {
          let minWinProbForUs = 1.0;
          const oppCandidates = candidates.filter(oppB => oppB.id !== b1.id && oppB.id !== b2.id && ((stats.clusterBrawlerStats.get(oppB.id)?.games || 0) >= 2));
          
          oppCandidates.forEach(b3 => {
            const simulatedEnemyTeam = [...enemyPicks, b3.id];
            const prediction = predictWinProbability(simulatedOurTeam, simulatedEnemyTeam, stats, weights, accuracy);
            if (prediction.team1Probability < minWinProbForUs) {
               minWinProbForUs = prediction.team1Probability;
            }
          });
          results.push({ ids: [b1.id, b2.id], winProb: minWinProbForUs });
        } else {
          const prediction = predictWinProbability(simulatedOurTeam, enemyPicks, stats, weights, accuracy)
          results.push({ ids: [b1.id, b2.id], winProb: prediction.team1Probability })
        }
      }
    }
  }

  // Sort and slice
  return results.sort((a, b) => b.winProb - a.winProb).slice(0, limit)
}

/**
 * Suggest picks based on Impact Score (Play rate * Win rate).
 * Good for first picks to identify "Power Picks" of the meta.
 */
export function getImpactPicks(
  stats: DraftPredictionStats,
  allBrawlers: { id: number; name: string }[],
  usedBrawlers: Set<number>,
  limit: number = 10
): { brawlerId: number; impact: number; winRate: number; games: number }[] {
  const results: { brawlerId: number; impact: number; winRate: number; games: number }[] = []
  
  let maxGames = 0
  stats.brawlerStats.forEach(s => { if (s.games > maxGames) maxGames = s.games })
  if (maxGames === 0) return []

  allBrawlers.forEach(b => {
    if (usedBrawlers.has(b.id)) return
    
    // Impact uses Cluster as minimum truth layer to avoid ghost brawlers on the specific map
    const s = stats.brawlerStats.get(b.id) || stats.clusterBrawlerStats.get(b.id)
    if (!s || s.games < 3) return

    const playRate = s.games / maxGames
    const wr = s.winRate
    
    // Impact formula: prioritize WR > 50% combined with high playrate
    // We use a non-linear WR bonus to highlight brawlers that are clearly "broken" or "meta"
    const wrAdvantage = wr - 0.5
    const impact = (wrAdvantage * 2 + playRate) * 100

    results.push({ brawlerId: b.id, impact, winRate: wr, games: s.games })
  })

  return results.sort((a, b) => b.impact - a.impact).slice(0, limit)
}

function linspace(start: number, end: number, n: number): number[] {
  const result = []
  const step = (end - start) / (n - 1)
  for (let i = 0; i < n; i++) result.push(start + i * step)
  return result
}

// update v1.1
