// lib/analytics/draftAssistant.ts
// Advanced Scrim-Learned Brawl Stars Draft Engine
// - Daily time-decay meta analysis (7D default + smart fallback)
// - First Pick (FP) vs Last Pick (LP) stage awareness
// - Ban Phase (Best Bans + Enemy Likely Bans) & Pick Phase (Best Picks + Enemy Next Pick)
// - Open Hard-Counter Exposure Risk & Ban-Unlocked Pick detection
// - Pair & 3-Man Trio Comp Synergy + 3v3 Face-to-Face Matchups (Bayesian smoothed)
// - Opponent Team intelligence (Target Bans, Deny/Steal value, Opponent Weaknesses)
// - Live Draft Win Probability Bar

import { Team } from "@/lib/teams";
import { getAllBrawlers, SimpleBrawler } from "@/lib/brawlers";
import { supabase } from "@/lib/supabaseClient";
import { matchBelongsToRegion } from "./mapAnalytics";
import {
  fetchRawTeamRows,
  normTag,
  resolveOurSide,
  sidePicks,
  RawRow,
} from "./teamDeepDive";

export type DraftSide = "FP" | "LP";
export type DraftPhase = "bans" | "picks";
export type DataSourceFilter = "all" | "scrim" | "tournament";
export type FearlessMode = "off" | "soft" | "hard";

export interface DraftAssistantParams {
  localTeam: Team | null;
  opponentTeam: Team | null;
  region: string;
  mapName: string;
  dataSource: DataSourceFilter;
  draftSide: DraftSide;
  phase: DraftPhase;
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
  fearlessMode?: FearlessMode;
  fearlessLocalBurned?: number[];
  fearlessEnemyBurned?: number[];
  upcomingMaps?: Array<{ setNumber: number; mapName: string }>;
}

export type RecommendationTag =
  | "SAFE FP"
  | "LAST PICK COUNTER"
  | "BAN UNLOCKED"
  | "HARD COUNTER"
  | "TRIO COMP"
  | "DENY PICK"
  | "COMFORT"
  | "RISING META"
  | "TARGET BAN"
  | "META MUST-BAN"
  | "DENY FP"
  | "ANTI-LOCAL"
  | "HIGH RISK";

export interface DraftRecommendation {
  rank: number;
  brawlerId: number;
  brawlerName: string;
  aiScore: number;
  pickRate: number;
  banRate: number;
  mapWinRate: number;
  vsEnemyWR: number | null; // null if no enemy picks yet
  synergyWR: number | null; // null if no allied picks yet
  teamPickRate: number; // local (for local recs) or opponent (for enemy/ban recs)
  enemyTeamPickRate: number; // opposite team's pick rate on this map
  teamWinRate: number | null;
  exposureRisk: number; // 0..100 (higher = more open counters)
  openCounters: string[]; // names of top open counters
  bannedCounters: string[]; // names of top counters that are banned!
  metaMomentum: "rising" | "falling" | "stable";
  tags: RecommendationTag[];
  reason: string;
  synergyScore: number;
  counterScore: number;
  comfortScore: number;
  keyFutureSets?: number[];
}

export interface LiveWinProbability {
  localWinPct: number;
  enemyWinPct: number;
  hasData: boolean;
  matchupEdge: number; // positive = favors local
  synergyEdge: number;
  metaEdge: number;
  comfortEdge: number;
}

export interface DraftTurnInfo {
  phase: DraftPhase;
  activeActor: "local" | "enemy" | "complete";
  activeSlotType: "localBan" | "enemyBan" | "localPick" | "enemyPick" | null;
  activeSlotIndex: number | null;
  pickNumber: number; // 1..6 during picks
  localStage: "FIRST_PICK" | "MID_PICK" | "LAST_PICK" | "COMPLETE";
  label: string;
}

export interface DraftAnalysisResult {
  localPickRecs: DraftRecommendation[];
  enemyPickRecs: DraftRecommendation[];
  localBanRecs: DraftRecommendation[];
  enemyBanRecs: DraftRecommendation[];
  winProbability: LiveWinProbability;
  turnInfo: DraftTurnInfo;
  metaSummary: {
    totalMatches: number;
    recent7dMatches: number;
    latestDate: string | null;
    usedFallbackWindow: boolean;
    totalAnalyzed: number;
  };
}

// ============================================================================
// DRAFT ORDER HELPERS (Real Brawl Stars Competitive Draft: 1 - 2,3 - 4,5 - 6)
// ============================================================================
export function getPickOrderNumbers(side: DraftSide): {
  localOrder: [number, number, number];
  enemyOrder: [number, number, number];
} {
  if (side === "FP") {
    return {
      localOrder: [1, 4, 5],
      enemyOrder: [2, 3, 6],
    };
  }
  return {
    localOrder: [2, 3, 6],
    enemyOrder: [1, 4, 5],
  };
}

export function computeDraftTurnInfo(params: {
  draftSide: DraftSide;
  phase: DraftPhase;
  localBans: (number | null)[];
  enemyBans: (number | null)[];
  localPicks: (number | null)[];
  enemyPicks: (number | null)[];
}): DraftTurnInfo {
  const { draftSide, phase, localBans, enemyBans, localPicks, enemyPicks } =
    params;

  // Determine Local's next pick stage regardless of current turn
  const localFilled = localPicks.filter((x) => x !== null && x > 0).length;
  const enemyFilled = enemyPicks.filter((x) => x !== null && x > 0).length;

  let localStage: DraftTurnInfo["localStage"] = "MID_PICK";
  if (localFilled >= 3) {
    localStage = "COMPLETE";
  } else if (draftSide === "FP" && localFilled === 0 && enemyFilled === 0) {
    localStage = "FIRST_PICK";
  } else if (draftSide === "LP" && localFilled === 2) {
    localStage = "LAST_PICK";
  } else {
    localStage = "MID_PICK";
  }

  if (phase === "bans") {
    const nextLocalBanIdx = localBans.findIndex((b) => !b);
    if (nextLocalBanIdx !== -1) {
      return {
        phase: "bans",
        activeActor: "local",
        activeSlotType: "localBan",
        activeSlotIndex: nextLocalBanIdx,
        pickNumber: 0,
        localStage,
        label: `Map Ban Phase — Your Ban #${nextLocalBanIdx + 1}`,
      };
    }
    const nextEnemyBanIdx = enemyBans.findIndex((b) => !b);
    if (nextEnemyBanIdx !== -1) {
      return {
        phase: "bans",
        activeActor: "enemy",
        activeSlotType: "enemyBan",
        activeSlotIndex: nextEnemyBanIdx,
        pickNumber: 0,
        localStage,
        label: `Map Ban Phase — Opponent Ban #${nextEnemyBanIdx + 1}`,
      };
    }
    return {
      phase: "bans",
      activeActor: "complete",
      activeSlotType: null,
      activeSlotIndex: null,
      pickNumber: 0,
      localStage,
      label: "All Map Bans Locked — Ready for Picks",
    };
  }

  // Picks Phase: follow exact 1 - 2,3 - 4,5 - 6 sequence
  const sequence: Array<{
    actor: "local" | "enemy";
    slotType: "localPick" | "enemyPick";
    slotIndex: number;
    pickNum: number;
  }> =
    draftSide === "FP"
      ? [
          { actor: "local", slotType: "localPick", slotIndex: 0, pickNum: 1 },
          { actor: "enemy", slotType: "enemyPick", slotIndex: 0, pickNum: 2 },
          { actor: "enemy", slotType: "enemyPick", slotIndex: 1, pickNum: 3 },
          { actor: "local", slotType: "localPick", slotIndex: 1, pickNum: 4 },
          { actor: "local", slotType: "localPick", slotIndex: 2, pickNum: 5 },
          { actor: "enemy", slotType: "enemyPick", slotIndex: 2, pickNum: 6 },
        ]
      : [
          { actor: "enemy", slotType: "enemyPick", slotIndex: 0, pickNum: 1 },
          { actor: "local", slotType: "localPick", slotIndex: 0, pickNum: 2 },
          { actor: "local", slotType: "localPick", slotIndex: 1, pickNum: 3 },
          { actor: "enemy", slotType: "enemyPick", slotIndex: 1, pickNum: 4 },
          { actor: "enemy", slotType: "enemyPick", slotIndex: 2, pickNum: 5 },
          { actor: "local", slotType: "localPick", slotIndex: 2, pickNum: 6 },
        ];

  for (const step of sequence) {
    const arr = step.actor === "local" ? localPicks : enemyPicks;
    if (!arr[step.slotIndex]) {
      return {
        phase: "picks",
        activeActor: step.actor,
        activeSlotType: step.slotType,
        activeSlotIndex: step.slotIndex,
        pickNumber: step.pickNum,
        localStage,
        label:
          step.actor === "local"
            ? `Pick #${step.pickNum} — Your Turn (${
                step.pickNum === 1
                  ? "First Pick"
                  : step.pickNum === 6
                  ? "Last Pick"
                  : "Mid Pick"
              })`
            : `Pick #${step.pickNum} — Opponent Turn`,
      };
    }
  }

  return {
    phase: "picks",
    activeActor: "complete",
    activeSlotType: null,
    activeSlotIndex: null,
    pickNumber: 6,
    localStage: "COMPLETE",
    label: "Draft Complete — 3v3 Matchup Ready",
  };
}

// ============================================================================
// IN-MEMORY CONTEXT CACHE (Instant recalculations on every pick/ban click)
// ============================================================================
interface WeightedStat {
  rawGames: number;
  wGames: number;
  wWins: number;
}

interface TeamProfile {
  totalGames: number;
  picksCount: Map<number, number>;
  picksWins: Map<number, number>;
  facedCount: Map<number, number>; // enemy played X against this team
  facedLosses: Map<number, number>; // this team LOST when facing X
  bansCount: Map<number, number>;
}

interface BuiltDraftContext {
  timestamp: number;
  totalMatches: number;
  recent7dMatches: number;
  totalWeightedMatches: number;
  latestDate: string | null;
  usedFallbackWindow: boolean;
  brawlerStats: Map<number, WeightedStat>;
  banStats: Map<number, { rawBans: number; wBans: number }>;
  recent3dPresence: Map<number, number>; // weighted picks+bans in last 3 days
  olderPresence: Map<number, number>; // weighted picks+bans before last 3 days
  recent3dTotalMatches: number;
  olderTotalMatches: number;
  pairStats: Map<string, WeightedStat>;
  trioStats: Map<string, WeightedStat>;
  vsStats: Map<string, WeightedStat>;
  hardCountersOf: Map<number, Array<{ counterId: number; wr: number; games: number; impact: number }>>;
  localProfile: TeamProfile;
  opponentProfile: TeamProfile;
}

interface RawDraftDataCache {
  timestamp: number;
  matches: any[];
  latestDate: string | null;
  usedFallbackWindow: boolean;
  localProfile: TeamProfile;
  opponentProfile: TeamProfile;
}

const rawDataCache = new Map<string, RawDraftDataCache>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function parseBrawlerId(v: any): number {
  if (typeof v === "number") return v > 0 ? v : 0;
  if (typeof v === "string") {
    const n = parseInt(v.trim(), 10);
    return !isNaN(n) && n > 0 ? n : 0;
  }
  return 0;
}

function daysBetween(dateA: string, dateB: string): number {
  const tA = Date.parse(dateA);
  const tB = Date.parse(dateB);
  if (isNaN(tA) || isNaN(tB)) return 7;
  return Math.max(0, Math.round(Math.abs(tA - tB) / (1000 * 60 * 60 * 24)));
}

function getDailyDecayWeight(daysAgo: number): number {
  if (daysAgo <= 1) return 1.35;
  if (daysAgo <= 3) return 1.15;
  if (daysAgo <= 7) return 1.0;
  if (daysAgo <= 14) return 0.72;
  if (daysAgo <= 30) return 0.45;
  return 0.25;
}

// Bayesian smoothed winrate (avoids 2/2 = 100% distorting rankings)
function smoothedWR(wWins: number, wGames: number, prior = 4.0): number {
  return ((wWins + prior * 0.5) / (wGames + prior)) * 100;
}

function emptyTeamProfile(): TeamProfile {
  return {
    totalGames: 0,
    picksCount: new Map(),
    picksWins: new Map(),
    facedCount: new Map(),
    facedLosses: new Map(),
    bansCount: new Map(),
  };
}

function buildTeamProfileFromRows(
  rows: (RawRow & Record<string, any>)[],
  teamTags: string[]
): TeamProfile {
  const profile = emptyTeamProfile();
  const normTags = teamTags.map(normTag);

  for (const row of rows) {
    const side = resolveOurSide(row, normTags);
    if (!side) continue;
    const oppSide = side === "team1" ? "team2" : "team1";

    profile.totalGames++;
    const won =
      (side === "team1" && row.result_team1 === "victory") ||
      (side === "team2" && row.result_team2 === "victory");

    const ourPicks = sidePicks(row, side);
    for (const p of ourPicks) {
      if (p.id) {
        profile.picksCount.set(p.id, (profile.picksCount.get(p.id) || 0) + 1);
        if (won) {
          profile.picksWins.set(p.id, (profile.picksWins.get(p.id) || 0) + 1);
        }
      }
    }

    const oppPicks = sidePicks(row, oppSide);
    for (const p of oppPicks) {
      if (p.id) {
        profile.facedCount.set(p.id, (profile.facedCount.get(p.id) || 0) + 1);
        if (!won) {
          profile.facedLosses.set(
            p.id,
            (profile.facedLosses.get(p.id) || 0) + 1
          );
        }
      }
    }

    // Track team's own bans if columns exist
    for (let i = 1; i <= 3; i++) {
      const bId = parseBrawlerId(row[`${side}_player${i}_ban_id`]);
      if (bId > 0) {
        profile.bansCount.set(bId, (profile.bansCount.get(bId) || 0) + 1);
      }
    }
  }

  return profile;
}

async function getOrFetchRawDraftData(params: {
  mapName: string;
  region: string;
  dataSource: DataSourceFilter;
  timeParams: { days?: number; startDate?: string; endDate?: string };
  localTeam: Team | null;
  opponentTeam: Team | null;
}): Promise<RawDraftDataCache> {
  const cacheKey = JSON.stringify({
    map: params.mapName,
    region: params.region,
    source: params.dataSource,
    time: params.timeParams,
    local: params.localTeam?.name || null,
    opp: params.opponentTeam?.name || null,
  });

  const cached = rawDataCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached;
  }

  const typesFilter =
    params.dataSource === "scrim"
      ? ["scrim"]
      : params.dataSource === "tournament"
      ? ["tournament"]
      : ["scrim", "tournament"];

  const fetchMatches = async (daysLimit: number) => {
    let q = supabase
      .from("DATABS")
      .select(
        "date, map, type, result_team1, result_team2, average_region_team1, average_region_team2, team1_player1_brawler_id, team1_player2_brawler_id, team1_player3_brawler_id, team2_player1_brawler_id, team2_player2_brawler_id, team2_player3_brawler_id, team1_player1_ban_id, team1_player2_ban_id, team1_player3_ban_id, team2_player1_ban_id, team2_player2_ban_id, team2_player3_ban_id"
      )
      .in("type", typesFilter)
      .order("date", { ascending: false })
      .limit(5000);

    if (params.mapName && params.mapName.toLowerCase() !== "all") {
      q = q.eq("map", params.mapName);
    }

    if (params.timeParams.startDate || params.timeParams.endDate) {
      if (params.timeParams.startDate)
        q = q.gte("date", params.timeParams.startDate);
      if (params.timeParams.endDate)
        q = q.lte("date", params.timeParams.endDate);
    } else if (daysLimit > 0) {
      const d = new Date();
      d.setDate(d.getDate() - daysLimit);
      q = q.gte("date", d.toISOString().split("T")[0]);
    }

    const { data } = await q;
    let rows = (data || []) as any[];
    if (params.region && params.region.toUpperCase() !== "ALL") {
      rows = rows.filter((m) => matchBelongsToRegion(m, params.region));
    }
    return rows;
  };

  const requestedDays = Number(params.timeParams.days ?? 7);
  let matches = await fetchMatches(requestedDays);
  let usedFallbackWindow = false;

  // Smart fallback: if 7D sample on a specific map is small (< 30 matches),
  // supplement with up to 30D weighted down by daily time-decay so 7D still dominates
  if (
    matches.length < 30 &&
    requestedDays > 0 &&
    requestedDays < 30 &&
    !params.timeParams.startDate
  ) {
    const expanded = await fetchMatches(30);
    if (expanded.length > matches.length) {
      matches = expanded;
      usedFallbackWindow = true;
    }
  }

  // Determine latest match date for relative daily decay
  const latestDate: string | null =
    matches.length > 0 && matches[0].date
      ? String(matches[0].date).slice(0, 10)
      : null;

  // Fetch Local & Opponent Team profiles in parallel (map-specific; fallback to 30D if needed)
  const teamDays = Math.max(requestedDays || 30, 14);
  const teamTimeParams =
    params.timeParams.startDate || params.timeParams.endDate
      ? params.timeParams
      : { days: teamDays };

  const fetchTeamProfile = async (team: Team | null): Promise<TeamProfile> => {
    if (!team || team.players.length === 0) return emptyTeamProfile();
    const tags = team.players.map((p) => p.TAG);
    let rows = await fetchRawTeamRows({
      playerTags: tags,
      mapName:
        params.mapName && params.mapName.toLowerCase() !== "all"
          ? params.mapName
          : undefined,
      ...teamTimeParams,
    });
    // If very few games on this map in the selected window, try 45 days for team comfort history
    if (rows.length < 4 && !params.timeParams.startDate) {
      const wider = await fetchRawTeamRows({
        playerTags: tags,
        mapName:
          params.mapName && params.mapName.toLowerCase() !== "all"
            ? params.mapName
            : undefined,
        days: 45,
      });
      if (wider.length > rows.length) rows = wider;
    }
    return buildTeamProfileFromRows(rows as any, tags);
  };

  const [localProfile, opponentProfile] = await Promise.all([
    fetchTeamProfile(params.localTeam),
    fetchTeamProfile(params.opponentTeam),
  ]);

  const raw: RawDraftDataCache = {
    timestamp: Date.now(),
    matches,
    latestDate,
    usedFallbackWindow,
    localProfile,
    opponentProfile,
  };
  rawDataCache.set(cacheKey, raw);
  return raw;
}

async function getOrBuildDraftContext(
  params: DraftAssistantParams,
  poolExcludedIds: Set<number>
): Promise<BuiltDraftContext> {
  const raw = await getOrFetchRawDraftData({
    mapName: params.mapName,
    region: params.region,
    dataSource: params.dataSource,
    timeParams: params.timeParams,
    localTeam: params.localTeam,
    opponentTeam: params.opponentTeam,
  });

  const { matches, latestDate, usedFallbackWindow, localProfile, opponentProfile } = raw;
  const referenceDate = latestDate || new Date().toISOString().split("T")[0];

  // Fearless / Ban-aware hybrid match relevance filter:
  // - If >= 3 of the 6 picks in a historical match are already burned/banned, exclude it
  //   (as long as at least 15 cleaner matches remain; otherwise keep at 0.15x so Set 5 never runs dry)
  // - 2/6 overlap -> 0.45x weight; 1/6 overlap -> 0.75x weight; 0/6 -> 1.0x weight
  const applyPoolFilter = poolExcludedIds.size > 0;
  let cleanMatchCount = 0;
  if (applyPoolFilter) {
    for (const m of matches) {
      let overlap = 0;
      const ids = [
        parseBrawlerId(m.team1_player1_brawler_id),
        parseBrawlerId(m.team1_player2_brawler_id),
        parseBrawlerId(m.team1_player3_brawler_id),
        parseBrawlerId(m.team2_player1_brawler_id),
        parseBrawlerId(m.team2_player2_brawler_id),
        parseBrawlerId(m.team2_player3_brawler_id),
      ];
      for (const id of ids) {
        if (id > 0 && poolExcludedIds.has(id)) overlap++;
      }
      if (overlap < 3) cleanMatchCount++;
    }
  }
  const hardDropThreePlus = applyPoolFilter && cleanMatchCount >= 15;

  const brawlerStats = new Map<number, WeightedStat>();
  const banStats = new Map<number, { rawBans: number; wBans: number }>();
  const recent3dPresence = new Map<number, number>();
  const olderPresence = new Map<number, number>();
  const pairStats = new Map<string, WeightedStat>();
  const trioStats = new Map<string, WeightedStat>();
  const vsStats = new Map<string, WeightedStat>();

  let totalWeightedMatches = 0;
  let recent7dMatches = 0;
  let recent3dTotalMatches = 0;
  let olderTotalMatches = 0;
  let effectiveMatchesCount = 0;

  const addWStat = (
    map: Map<any, WeightedStat>,
    key: any,
    w: number,
    won: boolean
  ) => {
    let st = map.get(key);
    if (!st) {
      st = { rawGames: 0, wGames: 0, wWins: 0 };
      map.set(key, st);
    }
    st.rawGames++;
    st.wGames += w;
    if (won) st.wWins += w;
  };

  for (const m of matches) {
    const t1 = [
      parseBrawlerId(m.team1_player1_brawler_id),
      parseBrawlerId(m.team1_player2_brawler_id),
      parseBrawlerId(m.team1_player3_brawler_id),
    ].filter((id) => id > 0);

    const t2 = [
      parseBrawlerId(m.team2_player1_brawler_id),
      parseBrawlerId(m.team2_player2_brawler_id),
      parseBrawlerId(m.team2_player3_brawler_id),
    ].filter((id) => id > 0);

    let poolWeight = 1.0;
    if (applyPoolFilter) {
      let overlap = 0;
      for (const id of t1) {
        if (poolExcludedIds.has(id)) overlap++;
      }
      for (const id of t2) {
        if (poolExcludedIds.has(id)) overlap++;
      }
      if (overlap >= 3) {
        if (hardDropThreePlus) continue;
        poolWeight = 0.15;
      } else if (overlap === 2) {
        poolWeight = 0.45;
      } else if (overlap === 1) {
        poolWeight = 0.75;
      }
    }

    effectiveMatchesCount++;
    const mDate = m.date ? String(m.date).slice(0, 10) : referenceDate;
    const dAgo = daysBetween(referenceDate, mDate);
    const w = getDailyDecayWeight(dAgo) * poolWeight;
    totalWeightedMatches += w;
    if (dAgo <= 7) recent7dMatches++;

    const isRecent3d = dAgo <= 3;
    if (isRecent3d) recent3dTotalMatches++;
    else olderTotalMatches++;

    const t1Won = m.result_team1 === "victory";

    const matchBans = new Set<number>();
    [
      m.team1_player1_ban_id,
      m.team1_player2_ban_id,
      m.team1_player3_ban_id,
      m.team2_player1_ban_id,
      m.team2_player2_ban_id,
      m.team2_player3_ban_id,
    ].forEach((rawBan) => {
      const id = parseBrawlerId(rawBan);
      if (id > 0) matchBans.add(id);
    });

    // Record bans
    matchBans.forEach((bId) => {
      let bst = banStats.get(bId);
      if (!bst) {
        bst = { rawBans: 0, wBans: 0 };
        banStats.set(bId, bst);
      }
      bst.rawBans++;
      bst.wBans += w;
      if (isRecent3d) {
        recent3dPresence.set(bId, (recent3dPresence.get(bId) || 0) + 1);
      } else {
        olderPresence.set(bId, (olderPresence.get(bId) || 0) + 1);
      }
    });

    // Individual picks
    for (const id of t1) {
      addWStat(brawlerStats, id, w, t1Won);
      if (isRecent3d) {
        recent3dPresence.set(id, (recent3dPresence.get(id) || 0) + 1);
      } else {
        olderPresence.set(id, (olderPresence.get(id) || 0) + 1);
      }
    }
    for (const id of t2) {
      addWStat(brawlerStats, id, w, !t1Won);
      if (isRecent3d) {
        recent3dPresence.set(id, (recent3dPresence.get(id) || 0) + 1);
      } else {
        olderPresence.set(id, (olderPresence.get(id) || 0) + 1);
      }
    }

    // Pairs
    for (let i = 0; i < t1.length; i++) {
      for (let j = i + 1; j < t1.length; j++) {
        addWStat(pairStats, `${t1[i]}-${t1[j]}`, w, t1Won);
        addWStat(pairStats, `${t1[j]}-${t1[i]}`, w, t1Won);
      }
    }
    for (let i = 0; i < t2.length; i++) {
      for (let j = i + 1; j < t2.length; j++) {
        addWStat(pairStats, `${t2[i]}-${t2[j]}`, w, !t1Won);
        addWStat(pairStats, `${t2[j]}-${t2[i]}`, w, !t1Won);
      }
    }

    // Exact 3-man Trios
    if (t1.length === 3) {
      const trioKey = [...t1].sort((a, b) => a - b).join("-");
      addWStat(trioStats, trioKey, w, t1Won);
    }
    if (t2.length === 3) {
      const trioKey = [...t2].sort((a, b) => a - b).join("-");
      addWStat(trioStats, trioKey, w, !t1Won);
    }

    // Face-to-Face Matchups (3x3)
    for (const a of t1) {
      for (const b of t2) {
        addWStat(vsStats, `${a}-${b}`, w, t1Won);
        addWStat(vsStats, `${b}-${a}`, w, !t1Won);
      }
    }
  }

  // Build automatic Hard-Counter Graph directly from Scrim/Tournament matchups
  // For every brawler targetId, find which counterIds beat it reliably on this map
  const hardCountersOf = new Map<
    number,
    Array<{ counterId: number; wr: number; games: number; impact: number }>
  >();

  vsStats.forEach((st, key) => {
    if (st.rawGames < 3) return;
    const [counterStr, targetStr] = key.split("-");
    const counterId = Number(counterStr);
    const targetId = Number(targetStr);
    if (!counterId || !targetId || counterId === targetId) return;

    const wr = smoothedWR(st.wWins, st.wGames, 3.5);
    if (wr >= 53.5) {
      const counterMeta = brawlerStats.get(counterId);
      const counterGames = counterMeta ? counterMeta.rawGames : 0;
      // Only consider real playable counters (at least 3 map games)
      if (counterGames < 3) return;
      const impact = (wr - 50) * Math.min(2.5, Math.sqrt(st.rawGames) / 2);
      let list = hardCountersOf.get(targetId);
      if (!list) {
        list = [];
        hardCountersOf.set(targetId, list);
      }
      list.push({ counterId, wr, games: st.rawGames, impact });
    }
  });

  hardCountersOf.forEach((list) => {
    list.sort((a, b) => b.impact - a.impact);
    if (list.length > 6) list.length = 6;
  });

  return {
    timestamp: Date.now(),
    totalMatches: effectiveMatchesCount,
    recent7dMatches,
    totalWeightedMatches,
    latestDate,
    usedFallbackWindow,
    brawlerStats,
    banStats,
    recent3dPresence,
    olderPresence,
    recent3dTotalMatches,
    olderTotalMatches,
    pairStats,
    trioStats,
    vsStats,
    hardCountersOf,
    localProfile,
    opponentProfile,
  };
}

function getTopMapPriorityIds(
  raw: RawDraftDataCache,
  limit: number
): Set<number> {
  const result = new Set<number>();
  if (raw.matches.length === 0) return result;

  const counts = new Map<number, number>();
  for (const m of raw.matches) {
    const ids = [
      parseBrawlerId(m.team1_player1_brawler_id),
      parseBrawlerId(m.team1_player2_brawler_id),
      parseBrawlerId(m.team1_player3_brawler_id),
      parseBrawlerId(m.team2_player1_brawler_id),
      parseBrawlerId(m.team2_player2_brawler_id),
      parseBrawlerId(m.team2_player3_brawler_id),
    ];
    for (const id of ids) {
      if (id > 0) counts.set(id, (counts.get(id) || 0) + 1);
    }
    const seenBans = new Set<number>();
    [
      m.team1_player1_ban_id,
      m.team1_player2_ban_id,
      m.team1_player3_ban_id,
      m.team2_player1_ban_id,
      m.team2_player2_ban_id,
      m.team2_player3_ban_id,
    ].forEach((rawBan) => {
      const id = parseBrawlerId(rawBan);
      if (id > 0 && !seenBans.has(id)) {
        seenBans.add(id);
        counts.set(id, (counts.get(id) || 0) + 0.75);
      }
    });
  }

  const scored: Array<{ id: number; score: number }> = [];
  counts.forEach((presence, id) => {
    const pr = presence / raw.matches.length;
    const localPr =
      raw.localProfile.totalGames > 0
        ? (raw.localProfile.picksCount.get(id) || 0) /
          raw.localProfile.totalGames
        : 0;
    scored.push({ id, score: pr * 100 + localPr * 65 });
  });
  scored.sort((a, b) => b.score - a.score);

  for (const top of scored.slice(0, limit)) {
    result.add(top.id);
  }
  return result;
}

// Compute KEY future sets: only tag a brawler with KEY S# if it is Top 12 on that upcoming map
// AND NOT already in the Top 10 of the current map (avoids spamming KEY on every universal meta pick).
async function computeUpcomingKeySetsMap(
  params: DraftAssistantParams
): Promise<Map<number, number[]>> {
  const keyMap = new Map<number, number[]>();
  const upcoming = (params.upcomingMaps || []).filter(
    (u) => u.mapName && u.mapName.toLowerCase() !== "all"
  );
  if (upcoming.length === 0) return keyMap;

  // Current map Top 10 priority brawlers
  let currentMapTop10 = new Set<number>();
  if (params.mapName && params.mapName.toLowerCase() !== "all") {
    try {
      const currentRaw = await getOrFetchRawDraftData({
        mapName: params.mapName,
        region: params.region,
        dataSource: params.dataSource,
        timeParams: params.timeParams,
        localTeam: params.localTeam,
        opponentTeam: params.opponentTeam,
      });
      currentMapTop10 = getTopMapPriorityIds(currentRaw, 10);
    } catch {
      // Ignore if current map lookup fails
    }
  }

  await Promise.all(
    upcoming.map(async (u) => {
      try {
        const raw = await getOrFetchRawDraftData({
          mapName: u.mapName,
          region: params.region,
          dataSource: params.dataSource,
          timeParams: params.timeParams,
          localTeam: params.localTeam,
          opponentTeam: params.opponentTeam,
        });
        const futureTop12 = getTopMapPriorityIds(raw, 12);
        futureTop12.forEach((brawlerId) => {
          if (currentMapTop10.has(brawlerId)) return;
          const list = keyMap.get(brawlerId) || [];
          if (!list.includes(u.setNumber)) list.push(u.setNumber);
          keyMap.set(brawlerId, list);
        });
      } catch {
        // Ignore non-critical upcoming map lookup error
      }
    })
  );

  keyMap.forEach((sets) => sets.sort((a, b) => a - b));
  return keyMap;
}

// ============================================================================
// CORE SCORING ENGINES (Picks, Bans, Win Probability)
// ============================================================================
function getMetaMomentum(
  ctx: BuiltDraftContext,
  brawlerId: number
): "rising" | "falling" | "stable" {
  if (ctx.recent3dTotalMatches < 8 || ctx.olderTotalMatches < 8) {
    return "stable";
  }
  const rRate =
    ((ctx.recent3dPresence.get(brawlerId) || 0) / ctx.recent3dTotalMatches) *
    100;
  const oRate =
    ((ctx.olderPresence.get(brawlerId) || 0) / ctx.olderTotalMatches) * 100;
  const diff = rRate - oRate;
  if (diff >= 3.5) return "rising";
  if (diff <= -3.5) return "falling";
  return "stable";
}

function scorePickCandidates(options: {
  ctx: BuiltDraftContext;
  availableBrawlers: SimpleBrawler[];
  brawlerNameMap: Map<number, string>;
  bannedIds: Set<number>;
  alliedPicks: number[];
  enemyPicks: number[];
  alliedProfile: TeamProfile;
  enemyProfile: TeamProfile;
  enemyRemainingPicks: number; // 0 if this is Last Pick!
  isFirstPickOverall: boolean;
  alliedTeamName: string;
  enemyTeamName: string;
}): DraftRecommendation[] {
  const {
    ctx,
    availableBrawlers,
    brawlerNameMap,
    bannedIds,
    alliedPicks,
    enemyPicks,
    alliedProfile,
    enemyProfile,
    enemyRemainingPicks,
    isFirstPickOverall,
    alliedTeamName,
    enemyTeamName,
  } = options;

  const isLastPick = enemyRemainingPicks === 0 && enemyPicks.length >= 2;
  const results: DraftRecommendation[] = [];

  for (const brawler of availableBrawlers) {
    const bStat = ctx.brawlerStats.get(brawler.id);
    const rawGames = bStat ? bStat.rawGames : 0;
    const wGames = bStat ? bStat.wGames : 0;
    const wWins = bStat ? bStat.wWins : 0;

    const pickRate =
      ctx.totalWeightedMatches > 0
        ? (wGames / ctx.totalWeightedMatches) * 100
        : 0;
    const banSt = ctx.banStats.get(brawler.id);
    const banRate =
      ctx.totalWeightedMatches > 0 && banSt
        ? (banSt.wBans / ctx.totalWeightedMatches) * 100
        : 0;
    const mapWinRate = wGames > 0 ? smoothedWR(wWins, wGames, 4.0) : 50;
    const momentum = getMetaMomentum(ctx, brawler.id);

    // 1. META STRENGTH SCORE (Presence + Bayesian WR + Daily Momentum)
    const sampleConf = Math.min(1.0, rawGames / 10.0);
    const presence = pickRate + banRate * 0.75;
    let metaScore = 0;

    if (rawGames < 3 || presence < 3.5) {
      metaScore = -28;
    } else {
      const presencePts = Math.min(34, Math.pow(presence, 0.85) * 2.4);
      const wrDeltaPts = (mapWinRate - 50) * 1.15 * sampleConf;
      const momentumPts =
        momentum === "rising" ? 3.5 : momentum === "falling" ? -1.5 : 0;
      metaScore =
        (presencePts + wrDeltaPts) * Math.max(0.4, sampleConf) + momentumPts;
    }

    // 2. FACE-TO-FACE COUNTER SCORE (vs Enemy Picks + Worst-Matchup Protection)
    let counterScore = 0;
    let vsEnemyWR: number | null = null;
    let bestCounterTarget = "";
    let bestCounterWR = 0;
    let worstMatchupWR = 100;
    let worstMatchupTarget = "";

    if (enemyPicks.length > 0) {
      let weightedSumWR = 0;
      let validEnemies = 0;
      let totalVsRaw = 0;

      for (const eId of enemyPicks) {
        const vs = ctx.vsStats.get(`${brawler.id}-${eId}`);
        if (vs && vs.rawGames > 0) {
          const wr = smoothedWR(vs.wWins, vs.wGames, 3.0);
          weightedSumWR += wr;
          validEnemies++;
          totalVsRaw += vs.rawGames;
          if (wr > bestCounterWR) {
            bestCounterWR = wr;
            bestCounterTarget = brawlerNameMap.get(eId) || "";
          }
          if (wr < worstMatchupWR) {
            worstMatchupWR = wr;
            worstMatchupTarget = brawlerNameMap.get(eId) || "";
          }
        }
      }

      if (validEnemies > 0) {
        vsEnemyWR = weightedSumWR / validEnemies;
        const vsConf = Math.min(1.0, totalVsRaw / (enemyPicks.length * 3.5));
        const phaseMult = isLastPick ? 2.15 : 1.35;
        counterScore = (vsEnemyWR - 50) * phaseMult * vsConf;

        // Penalize getting hard-countered by an existing enemy pick
        if (worstMatchupWR < 43) {
          counterScore -= (43 - worstMatchupWR) * (isLastPick ? 1.1 : 0.7);
        }
      }
    }

    // 3. SYNERGY SCORE (Pairs + Exact 3-Man Trio Comp!)
    let synergyScore = 0;
    let synergyWR: number | null = null;
    let hasStrongTrio = false;

    if (alliedPicks.length > 0) {
      let pairSumWR = 0;
      let pairValid = 0;
      let totalPairRaw = 0;

      for (const aId of alliedPicks) {
        const pSt = ctx.pairStats.get(`${brawler.id}-${aId}`);
        if (pSt && pSt.rawGames > 0) {
          pairSumWR += smoothedWR(pSt.wWins, pSt.wGames, 3.0);
          pairValid++;
          totalPairRaw += pSt.rawGames;
        }
      }

      if (pairValid > 0) {
        synergyWR = pairSumWR / pairValid;
        const pairConf = Math.min(1.0, totalPairRaw / (alliedPicks.length * 3.0));
        synergyScore = (synergyWR - 50) * 1.15 * pairConf;
      }

      // Bonus for proven 3-man Trio Comp when picking 3rd brawler
      if (alliedPicks.length === 2) {
        const trioKey = [...alliedPicks, brawler.id]
          .sort((a, b) => a - b)
          .join("-");
        const tSt = ctx.trioStats.get(trioKey);
        if (tSt && tSt.rawGames >= 2) {
          const trioWR = smoothedWR(tSt.wWins, tSt.wGames, 2.5);
          if (trioWR >= 53) {
            hasStrongTrio = true;
            synergyScore += Math.min(14, (trioWR - 48) * 1.1 + tSt.rawGames * 1.2);
            synergyWR = synergyWR !== null ? (synergyWR + trioWR) / 2 : trioWR;
          }
        }
      }
    }

    // 4. EXPOSURE RISK vs BAN-UNLOCKED BONUS (Smart Draft Phase Awareness!)
    const counters = ctx.hardCountersOf.get(brawler.id) || [];
    const openCounters: string[] = [];
    const bannedCounters: string[] = [];
    let openDangerRaw = 0;
    let bannedReliefRaw = 0;

    for (const c of counters) {
      const cName = brawlerNameMap.get(c.counterId) || "";
      if (bannedIds.has(c.counterId)) {
        if (cName) bannedCounters.push(cName);
        bannedReliefRaw += c.impact;
      } else if (!alliedPicks.includes(c.counterId) && !enemyPicks.includes(c.counterId)) {
        if (cName) openCounters.push(cName);
        // Weight higher if the OPPONENT actually plays this counter!
        const oppPlaysCounter =
          enemyProfile.totalGames > 0
            ? (enemyProfile.picksCount.get(c.counterId) || 0) /
              enemyProfile.totalGames
            : 0;
        const oppMult = oppPlaysCounter >= 0.1 ? 1.55 : oppPlaysCounter > 0 ? 1.2 : 0.9;
        openDangerRaw += c.impact * oppMult;
      }
    }

    const exposureRisk = isLastPick
      ? 0
      : Math.min(100, Math.round(openDangerRaw * 2.2));

    let exposureAdjustment = 0;
    if (isLastPick) {
      exposureAdjustment = 0;
    } else if (isFirstPickOverall) {
      exposureAdjustment =
        Math.min(9, bannedReliefRaw * 0.5) - Math.min(7, openDangerRaw * 0.22);
    } else {
      const remFactor = enemyRemainingPicks >= 2 ? 0.18 : 0.12;
      exposureAdjustment =
        Math.min(8, bannedReliefRaw * 0.45) -
        Math.min(6, openDangerRaw * remFactor);
    }

    // 5. ALLIED TEAM COMFORT + OPPONENT WEAKNESS + DENY VALUE
    const alliedGames = alliedProfile.picksCount.get(brawler.id) || 0;
    const alliedWins = alliedProfile.picksWins.get(brawler.id) || 0;
    const teamPickRate =
      alliedProfile.totalGames > 0
        ? (alliedGames / alliedProfile.totalGames) * 100
        : 0;
    const teamWinRate =
      alliedGames > 0 ? (alliedWins / alliedGames) * 100 : null;

    let comfortScore = 0;
    if (alliedGames > 0) {
      const usagePts = Math.min(12, teamPickRate * 0.45);
      const wrPts =
        teamWinRate !== null
          ? (teamWinRate - 50) * 0.22 * Math.min(1, alliedGames / 4)
          : 0;
      comfortScore = Math.max(-4, usagePts + wrPts);
    }

    // Opponent Weakness: does enemy lose often when facing this brawler?
    const oppFaced = enemyProfile.facedCount.get(brawler.id) || 0;
    const oppFacedLosses = enemyProfile.facedLosses.get(brawler.id) || 0;
    let oppWeaknessBonus = 0;
    if (oppFaced >= 3 && rawGames >= 4) {
      const wrAgainstEnemyTeam = (oppFacedLosses / oppFaced) * 100; // enemy lost = our win
      if (wrAgainstEnemyTeam >= 60) {
        oppWeaknessBonus = Math.min(6, (wrAgainstEnemyTeam - 50) * 0.2);
      }
    }

    // Deny / Steal Value: opponent plays it a lot AND still has picks left
    const oppOwnGames = enemyProfile.picksCount.get(brawler.id) || 0;
    const oppOwnPR =
      enemyProfile.totalGames > 0
        ? (oppOwnGames / enemyProfile.totalGames) * 100
        : 0;
    let denyBonus = 0;
    if (enemyRemainingPicks > 0 && oppOwnPR >= 14 && rawGames >= 3) {
      denyBonus = Math.min(8, (oppOwnPR - 10) * 0.32);
    }

    // COMBINE FINAL AI SCORE
    const rawScore =
      38 +
      metaScore +
      counterScore +
      synergyScore +
      exposureAdjustment +
      comfortScore +
      oppWeaknessBonus +
      denyBonus;

    const aiScore = Number(Math.min(99.0, Math.max(10.0, rawScore)).toFixed(1));

    // TAGS (Max 2 concise badges)
    const tags: RecommendationTag[] = [];
    if (isLastPick && counterScore >= 6) tags.push("LAST PICK COUNTER");
    else if (counterScore >= 6.5) tags.push("HARD COUNTER");

    if (bannedCounters.length >= 2 && bannedReliefRaw >= 8) {
      tags.push("BAN UNLOCKED");
    } else if (isFirstPickOverall && exposureRisk <= 22 && pickRate >= 6) {
      tags.push("SAFE FP");
    }

    if (hasStrongTrio) tags.push("TRIO COMP");
    if (denyBonus >= 4) tags.push("DENY PICK");
    if (comfortScore >= 6.5 && alliedGames >= 2) tags.push("COMFORT");
    if (momentum === "rising") tags.push("RISING META");

    // DYNAMIC REASON
    let reason = "";
    if (isLastPick && vsEnemyWR !== null && vsEnemyWR >= 54) {
      reason = `Lethal Last Pick: ${vsEnemyWR.toFixed(1)}% WR into enemy comp${
        bestCounterTarget ? ` (crushes ${bestCounterTarget})` : ""
      }.`;
    } else if (bannedCounters.length >= 2 && bannedReliefRaw >= 8) {
      reason = `Ban-Unlocked: key counters (${bannedCounters
        .slice(0, 2)
        .join(", ")}) are banned on this map.`;
    } else if (counterScore >= 6 && vsEnemyWR !== null) {
      reason = `Strong counter vs enemy draft (${vsEnemyWR.toFixed(1)}% WR${
        bestCounterTarget ? `, strong vs ${bestCounterTarget}` : ""
      }).`;
    } else if (hasStrongTrio && synergyWR !== null) {
      reason = `Proven 3-brawler scrim comp (${synergyWR.toFixed(
        1
      )}% synergy WR with your picks).`;
    } else if (denyBonus >= 4.5) {
      reason = `High-value Deny Pick: ${enemyTeamName} plays this ${oppOwnPR.toFixed(
        0
      )}% of games here.`;
    } else if (synergyScore >= 5 && synergyWR !== null) {
      reason = `Great synergy with current picks (${synergyWR.toFixed(
        1
      )}% duo WR in recent scrims).`;
    } else if (isFirstPickOverall && exposureRisk <= 25 && pickRate >= 6) {
      reason = `Safe First Pick (${pickRate.toFixed(
        1
      )}% PR, ${mapWinRate.toFixed(1)}% WR, low counter exposure).`;
    } else if (comfortScore >= 6 && alliedGames >= 2) {
      reason = `${alliedTeamName} comfort pick (${teamPickRate.toFixed(
        0
      )}% PR, ${teamWinRate?.toFixed(0)}% WR on this map).`;
    } else if (oppWeaknessBonus >= 4) {
      reason = `${enemyTeamName} struggles facing this brawler on this map.`;
    } else if (rawGames >= 5) {
      reason = `Meta pick in recent scrims (${pickRate.toFixed(
        1
      )}% PR, ${mapWinRate.toFixed(1)}% WR).`;
    } else {
      reason = `Situational pick matching current draft pool.`;
    }

    if (worstMatchupWR < 42 && worstMatchupTarget && enemyPicks.length > 0) {
      reason += ` Watch out vs ${worstMatchupTarget}.`;
    }

    results.push({
      rank: 0,
      brawlerId: brawler.id,
      brawlerName: brawler.name,
      aiScore,
      pickRate: Number(pickRate.toFixed(1)),
      banRate: Number(banRate.toFixed(1)),
      mapWinRate: Number(mapWinRate.toFixed(1)),
      vsEnemyWR: vsEnemyWR !== null ? Number(vsEnemyWR.toFixed(1)) : null,
      synergyWR: synergyWR !== null ? Number(synergyWR.toFixed(1)) : null,
      teamPickRate: Number(teamPickRate.toFixed(1)),
      enemyTeamPickRate: Number(oppOwnPR.toFixed(1)),
      teamWinRate:
        teamWinRate !== null ? Number(teamWinRate.toFixed(1)) : null,
      exposureRisk,
      openCounters: openCounters.slice(0, 3),
      bannedCounters: bannedCounters.slice(0, 3),
      metaMomentum: momentum,
      tags: tags.slice(0, 2),
      reason,
      synergyScore,
      counterScore,
      comfortScore,
    });
  }

  const filtered = results.filter((r) => r.aiScore >= 22);
  filtered.sort((a, b) => b.aiScore - a.aiScore);
  filtered.forEach((r, i) => {
    r.rank = i + 1;
  });
  return filtered;
}

function scoreBanCandidates(options: {
  ctx: BuiltDraftContext;
  availableBrawlers: SimpleBrawler[];
  alliedProfile: TeamProfile;
  enemyProfile: TeamProfile;
  hasFirstPick: boolean;
  alliedTeamName: string;
  enemyTeamName: string;
}): DraftRecommendation[] {
  const {
    ctx,
    availableBrawlers,
    alliedProfile,
    enemyProfile,
    hasFirstPick,
    alliedTeamName,
    enemyTeamName,
  } = options;

  const results: DraftRecommendation[] = [];

  for (const brawler of availableBrawlers) {
    const bStat = ctx.brawlerStats.get(brawler.id);
    const rawGames = bStat ? bStat.rawGames : 0;
    const wGames = bStat ? bStat.wGames : 0;
    const wWins = bStat ? bStat.wWins : 0;

    const pickRate =
      ctx.totalWeightedMatches > 0
        ? (wGames / ctx.totalWeightedMatches) * 100
        : 0;
    const banSt = ctx.banStats.get(brawler.id);
    const banRate =
      ctx.totalWeightedMatches > 0 && banSt
        ? (banSt.wBans / ctx.totalWeightedMatches) * 100
        : 0;
    const mapWinRate = wGames > 0 ? smoothedWR(wWins, wGames, 4.0) : 50;
    const momentum = getMetaMomentum(ctx, brawler.id);

    // 1. Map Meta Threat (high pickRate + high banRate + high WR)
    const metaPresence = pickRate + banRate * 1.1;
    let metaThreat = 0;
    if (rawGames < 2 && banRate < 2) {
      metaThreat = -25;
    } else {
      metaThreat =
        Math.min(34, Math.pow(metaPresence, 0.85) * 2.1) +
        Math.max(0, (mapWinRate - 50) * 0.9) +
        (momentum === "rising" ? 4.5 : 0);
    }

    // 2. Opponent Target-Ban Value (they play it heavily / win with it on this map)
    const oppGames = enemyProfile.picksCount.get(brawler.id) || 0;
    const oppWins = enemyProfile.picksWins.get(brawler.id) || 0;
    const oppPickRate =
      enemyProfile.totalGames > 0
        ? (oppGames / enemyProfile.totalGames) * 100
        : 0;
    const oppWR = oppGames > 0 ? (oppWins / oppGames) * 100 : null;

    let targetBanPts = 0;
    if (oppGames > 0) {
      targetBanPts = Math.min(28, oppPickRate * 0.95);
      if (oppWR !== null && oppWR >= 55 && oppGames >= 2) {
        targetBanPts += Math.min(8, (oppWR - 50) * 0.25);
      }
    }

    // 3. Threat against Allied Team (allied loses often when facing this brawler)
    const alliedFaced = alliedProfile.facedCount.get(brawler.id) || 0;
    const alliedFacedLosses = alliedProfile.facedLosses.get(brawler.id) || 0;
    let antiAlliedPts = 0;
    let alliedLossRateVs = 0;
    if (alliedFaced >= 2) {
      alliedLossRateVs = (alliedFacedLosses / alliedFaced) * 100;
      if (alliedLossRateVs >= 55) {
        antiAlliedPts = Math.min(14, (alliedLossRateVs - 50) * 0.45);
      }
    }

    // 4. FP vs LP Ban Strategy Adjustment
    const alliedGames = alliedProfile.picksCount.get(brawler.id) || 0;
    const alliedPickRate =
      alliedProfile.totalGames > 0
        ? (alliedGames / alliedProfile.totalGames) * 100
        : 0;

    let sideStrategyAdj = 0;
    if (hasFirstPick) {
      // If we have FP and WE love playing this brawler, don't ban our own FP unless enemy dominates with it
      if (alliedPickRate >= 15 && oppPickRate < alliedPickRate) {
        sideStrategyAdj -= Math.min(14, (alliedPickRate - oppPickRate) * 0.45);
      }
    } else {
      // If we have LP, opponent gets First Pick! Banning S-tier safe FP brawlers is critical
      const counters = ctx.hardCountersOf.get(brawler.id) || [];
      if (metaPresence >= 18 && counters.length <= 2) {
        sideStrategyAdj += 7.5; // High priority "Deny FP" ban
      }
      // Small penalty if we play it heavily and enemy never touches it
      if (alliedPickRate >= 18 && oppPickRate < 5) {
        sideStrategyAdj -= 6;
      }
    }

    const rawScore =
      28 + metaThreat + targetBanPts + antiAlliedPts + sideStrategyAdj;
    const aiScore = Number(Math.min(99.0, Math.max(10.0, rawScore)).toFixed(1));

    const tags: RecommendationTag[] = [];
    if (targetBanPts >= 12) tags.push("TARGET BAN");
    if (!hasFirstPick && sideStrategyAdj >= 6) tags.push("DENY FP");
    if (banRate >= 15 || metaPresence >= 28) tags.push("META MUST-BAN");
    if (antiAlliedPts >= 6) tags.push("ANTI-LOCAL");
    if (momentum === "rising") tags.push("RISING META");

    let reason = "";
    if (targetBanPts >= 12 && oppWR !== null) {
      reason = `Target Ban vs ${enemyTeamName}: ${oppPickRate.toFixed(
        0
      )}% PR (${oppWR.toFixed(0)}% WR) on this map.`;
    } else if (!hasFirstPick && sideStrategyAdj >= 6) {
      reason = `Deny First Pick: top S-tier opener (${pickRate.toFixed(
        1
      )}% PR, ${banRate.toFixed(1)}% Ban Rate).`;
    } else if (antiAlliedPts >= 6) {
      reason = `${alliedTeamName} struggles vs this pick (${alliedLossRateVs.toFixed(
        0
      )}% loss rate facing it).`;
    } else if (banRate >= 12) {
      reason = `Priority map ban in recent scrims (${banRate.toFixed(
        1
      )}% Ban Rate, ${mapWinRate.toFixed(1)}% WR).`;
    } else {
      reason = `High meta threat on this map (${pickRate.toFixed(
        1
      )}% PR, ${mapWinRate.toFixed(1)}% WR).`;
    }

    results.push({
      rank: 0,
      brawlerId: brawler.id,
      brawlerName: brawler.name,
      aiScore,
      pickRate: Number(pickRate.toFixed(1)),
      banRate: Number(banRate.toFixed(1)),
      mapWinRate: Number(mapWinRate.toFixed(1)),
      vsEnemyWR: alliedFaced >= 2 ? Number((100 - alliedLossRateVs).toFixed(1)) : null,
      synergyWR: null,
      teamPickRate: Number(oppPickRate.toFixed(1)),
      enemyTeamPickRate: Number(alliedPickRate.toFixed(1)),
      teamWinRate: oppWR !== null ? Number(oppWR.toFixed(1)) : null,
      exposureRisk: 0,
      openCounters: [],
      bannedCounters: [],
      metaMomentum: momentum,
      tags: tags.slice(0, 2),
      reason,
      synergyScore: 0,
      counterScore: targetBanPts,
      comfortScore: antiAlliedPts,
    });
  }

  const filtered = results.filter((r) => r.aiScore >= 24);
  filtered.sort((a, b) => b.aiScore - a.aiScore);
  filtered.forEach((r, i) => {
    r.rank = i + 1;
  });
  return filtered;
}

function computeLiveWinProbability(
  ctx: BuiltDraftContext,
  localPicks: number[],
  enemyPicks: number[]
): LiveWinProbability {
  if (localPicks.length === 0 && enemyPicks.length === 0) {
    return {
      localWinPct: 50,
      enemyWinPct: 50,
      hasData: false,
      matchupEdge: 0,
      synergyEdge: 0,
      metaEdge: 0,
      comfortEdge: 0,
    };
  }

  // 1. Head-to-Head 3v3 Matchup Edge
  let matchupSum = 0;
  let matchupPairs = 0;
  for (const lId of localPicks) {
    for (const eId of enemyPicks) {
      const vs = ctx.vsStats.get(`${lId}-${eId}`);
      if (vs && vs.rawGames > 0) {
        const wr = smoothedWR(vs.wWins, vs.wGames, 3.5);
        matchupSum += wr - 50;
        matchupPairs++;
      }
    }
  }
  const matchupEdge = matchupPairs > 0 ? matchupSum / matchupPairs : 0;

  // 2. Synergy Edge (Local internal pairs/trio vs Enemy internal pairs/trio)
  const calcTeamSynergy = (picks: number[]) => {
    if (picks.length < 2) return 0;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < picks.length; i++) {
      for (let j = i + 1; j < picks.length; j++) {
        const p = ctx.pairStats.get(`${picks[i]}-${picks[j]}`);
        if (p && p.rawGames > 0) {
          sum += smoothedWR(p.wWins, p.wGames, 3.5) - 50;
          count++;
        }
      }
    }
    if (picks.length === 3) {
      const t = ctx.trioStats.get([...picks].sort((a, b) => a - b).join("-"));
      if (t && t.rawGames >= 2) {
        sum += (smoothedWR(t.wWins, t.wGames, 3.0) - 50) * 1.5;
        count += 1.5;
      }
    }
    return count > 0 ? sum / count : 0;
  };
  const synergyEdge = calcTeamSynergy(localPicks) - calcTeamSynergy(enemyPicks);

  // 3. Base Map Meta Edge
  const calcMeta = (picks: number[]) => {
    if (picks.length === 0) return 0;
    let sum = 0;
    for (const id of picks) {
      const st = ctx.brawlerStats.get(id);
      if (st && st.rawGames > 0) {
        sum += smoothedWR(st.wWins, st.wGames, 5.0) - 50;
      }
    }
    return sum / picks.length;
  };
  const metaEdge = calcMeta(localPicks) - calcMeta(enemyPicks);

  // 4. Team Comfort Edge
  const calcComfort = (picks: number[], profile: TeamProfile) => {
    if (picks.length === 0 || profile.totalGames === 0) return 0;
    let sum = 0;
    for (const id of picks) {
      const g = profile.picksCount.get(id) || 0;
      const w = profile.picksWins.get(id) || 0;
      if (g > 0) {
        sum += smoothedWR(w, g, 3.0) - 50;
      }
    }
    return sum / picks.length;
  };
  const comfortEdge =
    calcComfort(localPicks, ctx.localProfile) -
    calcComfort(enemyPicks, ctx.opponentProfile);

  // Weighted total shift from 50%
  const delta =
    matchupEdge * 0.9 +
    synergyEdge * 0.5 +
    metaEdge * 0.55 +
    comfortEdge * 0.3;

  const localWinPct = Math.round(Math.min(82, Math.max(18, 50 + delta)));
  return {
    localWinPct,
    enemyWinPct: 100 - localWinPct,
    hasData: true,
    matchupEdge: Number(matchupEdge.toFixed(1)),
    synergyEdge: Number(synergyEdge.toFixed(1)),
    metaEdge: Number(metaEdge.toFixed(1)),
    comfortEdge: Number(comfortEdge.toFixed(1)),
  };
}

// ============================================================================
// MAIN PUBLIC ENTRY POINT
// ============================================================================
export async function analyzeDraftState(
  params: DraftAssistantParams
): Promise<DraftAnalysisResult> {
  const allBrawlers = getAllBrawlers();
  const brawlerNameMap = new Map<number, string>();
  allBrawlers.forEach((b) => brawlerNameMap.set(b.id, b.name));

  // Collect banned & Fearless-burned IDs
  const fearlessMode: FearlessMode = params.fearlessMode || "off";
  const bannedIds = new Set<number>();
  [...params.globalBans, ...params.localBans, ...params.enemyBans].forEach(
    (id) => {
      if (id && id > 0) bannedIds.add(id);
    }
  );

  const localBurnedSet = new Set<number>(
    fearlessMode !== "off"
      ? (params.fearlessLocalBurned || []).filter((id) => id > 0)
      : []
  );
  const enemyBurnedSet = new Set<number>(
    fearlessMode !== "off"
      ? (params.fearlessEnemyBurned || []).filter((id) => id > 0)
      : []
  );
  const allBurnedSet = new Set<number>([...localBurnedSet, ...enemyBurnedSet]);

  // Pool of excluded/burned brawlers for historical match filtering
  const poolExcludedIds = new Set<number>([...bannedIds, ...allBurnedSet]);

  const [ctx, upcomingKeyMap] = await Promise.all([
    getOrBuildDraftContext(params, poolExcludedIds),
    fearlessMode !== "off"
      ? computeUpcomingKeySetsMap(params)
      : Promise.resolve(new Map<number, number[]>()),
  ]);

  const activeLocalPicks = params.localPicks.filter(
    (id): id is number => id !== null && id > 0
  );
  const activeEnemyPicks = params.enemyPicks.filter(
    (id): id is number => id !== null && id > 0
  );

  // Hard Fearless: burned picks from previous sets are unavailable for BOTH sides (picks, bans & counters).
  // Soft Fearless: each team cannot re-pick their own burned brawlers; opponent's burned brawlers can't counter us and shouldn't be banned.
  const localPickBlock =
    fearlessMode === "hard"
      ? allBurnedSet
      : fearlessMode === "soft"
      ? localBurnedSet
      : new Set<number>();
  const enemyPickBlock =
    fearlessMode === "hard"
      ? allBurnedSet
      : fearlessMode === "soft"
      ? enemyBurnedSet
      : new Set<number>();

  const localBannedForCounters = new Set<number>([
    ...bannedIds,
    ...(fearlessMode === "hard"
      ? allBurnedSet
      : fearlessMode === "soft"
      ? enemyBurnedSet
      : []),
  ]);
  const enemyBannedForCounters = new Set<number>([
    ...bannedIds,
    ...(fearlessMode === "hard"
      ? allBurnedSet
      : fearlessMode === "soft"
      ? localBurnedSet
      : []),
  ]);

  const localAvailableForPicks = allBrawlers.filter(
    (b) =>
      !bannedIds.has(b.id) &&
      !localPickBlock.has(b.id) &&
      !activeLocalPicks.includes(b.id) &&
      !activeEnemyPicks.includes(b.id)
  );
  const enemyAvailableForPicks = allBrawlers.filter(
    (b) =>
      !bannedIds.has(b.id) &&
      !enemyPickBlock.has(b.id) &&
      !activeLocalPicks.includes(b.id) &&
      !activeEnemyPicks.includes(b.id)
  );

  // Don't recommend banning brawlers the enemy can't even pick
  const localAvailableForBans = allBrawlers.filter(
    (b) => !localBannedForCounters.has(b.id)
  );
  const enemyAvailableForBans = allBrawlers.filter(
    (b) => !enemyBannedForCounters.has(b.id)
  );

  const turnInfo = computeDraftTurnInfo({
    draftSide: params.draftSide,
    phase: params.phase,
    localBans: params.localBans,
    enemyBans: params.enemyBans,
    localPicks: params.localPicks,
    enemyPicks: params.enemyPicks,
  });

  const localName = params.localTeam?.name || "Local";
  const enemyName = params.opponentTeam?.name || "Opponent";

  // Remaining picks for each side
  const enemyRemainingPicks = Math.max(0, 3 - activeEnemyPicks.length);
  const localRemainingPicks = Math.max(0, 3 - activeLocalPicks.length);

  // 1. Best Picks for YOUR Team (Local) — strictly respecting FP/LP, stage & Fearless
  const localPickRecs = scorePickCandidates({
    ctx,
    availableBrawlers: localAvailableForPicks,
    brawlerNameMap,
    bannedIds: localBannedForCounters,
    alliedPicks: activeLocalPicks,
    enemyPicks: activeEnemyPicks,
    alliedProfile: ctx.localProfile,
    enemyProfile: ctx.opponentProfile,
    enemyRemainingPicks,
    isFirstPickOverall:
      params.draftSide === "FP" &&
      activeLocalPicks.length === 0 &&
      activeEnemyPicks.length === 0,
    alliedTeamName: localName,
    enemyTeamName: enemyName,
  });

  // 2. Predicted Next Pick for OPPONENT Team (separate tab, never mixed!)
  const enemyPickRecs = scorePickCandidates({
    ctx,
    availableBrawlers: enemyAvailableForPicks,
    brawlerNameMap,
    bannedIds: enemyBannedForCounters,
    alliedPicks: activeEnemyPicks,
    enemyPicks: activeLocalPicks,
    alliedProfile: ctx.opponentProfile,
    enemyProfile: ctx.localProfile,
    enemyRemainingPicks: localRemainingPicks,
    isFirstPickOverall:
      params.draftSide === "LP" &&
      activeLocalPicks.length === 0 &&
      activeEnemyPicks.length === 0,
    alliedTeamName: enemyName,
    enemyTeamName: localName,
  });

  // 3. Best Map Bans for YOUR Team (Local)
  const localBanRecs = scoreBanCandidates({
    ctx,
    availableBrawlers: localAvailableForBans,
    alliedProfile: ctx.localProfile,
    enemyProfile: ctx.opponentProfile,
    hasFirstPick: params.draftSide === "FP",
    alliedTeamName: localName,
    enemyTeamName: enemyName,
  });

  // 4. Likely Map Bans by OPPONENT Team
  const enemyBanRecs = scoreBanCandidates({
    ctx,
    availableBrawlers: enemyAvailableForBans,
    alliedProfile: ctx.opponentProfile,
    enemyProfile: ctx.localProfile,
    hasFirstPick: params.draftSide === "LP",
    alliedTeamName: enemyName,
    enemyTeamName: localName,
  });

  // Attach future-set key badges (e.g. KEY S3, KEY S5) when upcoming maps are planned
  if (upcomingKeyMap.size > 0) {
    const attachKeySets = (list: DraftRecommendation[]) => {
      for (const rec of list) {
        const sets = upcomingKeyMap.get(rec.brawlerId);
        if (sets && sets.length > 0) {
          rec.keyFutureSets = sets;
        }
      }
    };
    attachKeySets(localPickRecs);
    attachKeySets(enemyPickRecs);
    attachKeySets(localBanRecs);
    attachKeySets(enemyBanRecs);
  }

  // 5. Live Win Probability Bar
  const winProbability = computeLiveWinProbability(
    ctx,
    activeLocalPicks,
    activeEnemyPicks
  );

  return {
    localPickRecs,
    enemyPickRecs,
    localBanRecs,
    enemyBanRecs,
    winProbability,
    turnInfo,
    metaSummary: {
      totalMatches: ctx.totalMatches,
      recent7dMatches: ctx.recent7dMatches,
      latestDate: ctx.latestDate,
      usedFallbackWindow: ctx.usedFallbackWindow,
      totalAnalyzed:
        params.phase === "bans"
          ? localAvailableForBans.length
          : localAvailableForPicks.length,
    },
  };
}

// Keep backwards-compatible export just in case any other module imports it
export async function calculateDraftRecommendations(
  params: Omit<DraftAssistantParams, "dataSource" | "draftSide" | "phase">
): Promise<{
  recommendations: DraftRecommendation[];
  totalAnalyzed: number;
}> {
  const res = await analyzeDraftState({
    ...params,
    dataSource: "all",
    draftSide: "FP",
    phase: "picks",
  });
  return {
    recommendations: res.localPickRecs,
    totalAnalyzed: res.metaSummary.totalAnalyzed,
  };
}
