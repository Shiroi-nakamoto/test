import { supabase } from "@/lib/supabaseClient";
import { getTeamFromTags, getAllTeams, getTeamLogoUrl, Team } from "@/lib/teams";
import brawlersData from "@/data/brawlers.json";

export interface ScrimGame {
  id: number;
  gameNumber: number;
  resultTeam1: string; // 'victory' | 'defeat' | 'draw'
  resultTeam2: string;
  t1Picks: { id: number | null; name: string; banId: number | null; banName: string }[];
  t2Picks: { id: number | null; name: string; banId: number | null; banName: string }[];
}

export interface ScrimSet {
  setId: string;
  map: string;
  mapId?: number;
  mode: string;
  time: string;
  scoreT1: number;
  scoreT2: number;
  winner: 1 | 2 | 0; // 1 = T1, 2 = T2, 0 = draw
  games: ScrimGame[];
}

export interface ScrimMatchup {
  id: string;
  date: string;
  time: string;
  team1Name: string;
  team1Logo: string;
  team2Name: string;
  team2Logo: string;
  scoreT1: number; // Sets won by team 1
  scoreT2: number; // Sets won by team 2
  sets: ScrimSet[];
  predictedGlobalBans: { id: number; name: string }[];
  gbStatus: "bans" | "no_gb" | "not_enough_sets";
  isFearless?: boolean;
}

export interface ScrimsFilterParams {
  team?: string;
  region?: string;
  days?: number;
  startDate?: string;
  endDate?: string;
}

export interface MostActiveTeam {
  name: string;
  logo: string;
  sets: number;
  wins: number;
  losses: number;
}

export interface ModeCount {
  mode: string;
  label: string;
  iconUrl: string;
  count: number;
}

export interface ScrimsDashboardData {
  matchups: ScrimMatchup[];
  mostActive: MostActiveTeam[];
  modesPlayed: ModeCount[];
  totalSets: number;
  totalTeams: number;
  totalMatchups: number;
}

export const MODE_CONFIG: Record<string, { label: string; iconUrl: string }> = {
  brawlBall: {
    label: "Brawl Ball",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000005.png",
  },
  brawlball: {
    label: "Brawl Ball",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000005.png",
  },
  hotZone: {
    label: "Hot Zone",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000017.png",
  },
  hotzone: {
    label: "Hot Zone",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000017.png",
  },
  knockout: {
    label: "Knockout",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000020.png",
  },
  heist: {
    label: "Heist",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000002.png",
  },
  bounty: {
    label: "Bounty",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000003.png",
  },
  gemGrab: {
    label: "Gem Grab",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000000.png",
  },
  gemgrab: {
    label: "Gem Grab",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000000.png",
  },
};

const SCRIMS_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutos
const SCRIMS_CACHE_MAX_ENTRIES = 24;
const scrimsCache = new Map<string, { data: ScrimsDashboardData; timestamp: number }>();
const scrimsInFlight = new Map<string, Promise<ScrimsDashboardData>>();

/**
 * Obtiene y agrupa todas las scrims por enfrentamientos (Matchups) y sets
 * Con caché en memoria (3 min) y deduplicación de peticiones concurrentes.
 */
export async function getScrimsDashboardData(
  params: ScrimsFilterParams = {}
): Promise<ScrimsDashboardData> {
  const cacheKey = JSON.stringify({
    region: (params.region || "ALL").toUpperCase(),
    days: params.startDate || params.endDate ? null : (params.days ?? 0),
    startDate: params.startDate || null,
    endDate: params.endDate || null,
  });

  const cached = scrimsCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < SCRIMS_CACHE_TTL_MS) {
    return cached.data;
  }

  const inFlight = scrimsInFlight.get(cacheKey);
  if (inFlight) return inFlight;

  const promise = computeScrimsDashboardData(params).then((result) => {
    if (scrimsCache.size >= SCRIMS_CACHE_MAX_ENTRIES) {
      const oldestKey = scrimsCache.keys().next().value;
      if (oldestKey !== undefined) scrimsCache.delete(oldestKey);
    }
    scrimsCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  });

  scrimsInFlight.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    scrimsInFlight.delete(cacheKey);
  }
}

async function computeScrimsDashboardData(
  params: ScrimsFilterParams = {}
): Promise<ScrimsDashboardData> {
  const allTeams = getAllTeams();

  // Tier S y Tier A únicamente
  const tierSAOnlyTeams = new Set<string>();
  allTeams.forEach((t) => {
    if (t.tier === "S" || t.tier === "A") {
      tierSAOnlyTeams.add(t.name.toUpperCase());
    }
  });

  const buildBaseQuery = () => {
    let q = supabase
      .from("DATABS")
      .select(
        "id, match_hash, set_id, set_game_number, set_total_games, set_score, is_decisive_game, date, time, map, map_id, mode, type, result_team1, result_team2, team1_name, team2_name, team1_player1_tag, team1_player2_tag, team1_player3_tag, team2_player1_tag, team2_player2_tag, team2_player3_tag, team1_player1_brawler, team1_player1_brawler_id, team1_player1_ban, team1_player1_ban_id, team1_player2_brawler, team1_player2_brawler_id, team1_player2_ban, team1_player2_ban_id, team1_player3_brawler, team1_player3_brawler_id, team1_player3_ban, team1_player3_ban_id, team2_player1_brawler, team2_player1_brawler_id, team2_player1_ban, team2_player1_ban_id, team2_player2_brawler, team2_player2_brawler_id, team2_player2_ban, team2_player2_ban_id, team2_player3_brawler, team2_player3_brawler_id, team2_player3_ban, team2_player3_ban_id, average_region_team1, average_region_team2"
      )
      .eq("type", "scrim")
      .not("set_id", "is", null)
      .order("date", { ascending: false })
      .order("time", { ascending: false })
      .order("id", { ascending: false });

    if (params.region && params.region.toUpperCase() !== "ALL") {
      const reg = params.region.toLowerCase();
      q = q.or(`average_region_team1.ilike.${reg},average_region_team2.ilike.${reg}`);
    } else {
      // Excluir solo filas donde AMBOS lados son unknown
      q = q.or("average_region_team1.neq.unknown,average_region_team2.neq.unknown");
    }

    if (params.startDate || params.endDate) {
      if (params.startDate) q = q.gte("date", params.startDate);
      if (params.endDate) q = q.lte("date", params.endDate);
    } else if (typeof params.days === "number" && params.days > 0) {
      const d = new Date();
      d.setDate(d.getDate() - params.days);
      q = q.gte("date", d.toISOString().split("T")[0]);
    }

    return q;
  };

  // Descargar todos los bloques de scrims competitivos en lotes paralelos (hasta 30,000 filas)
  const PAGE_SIZE = 1000;
  const MAX_PAGES = 30;
  const BATCH_SIZE = 3;
  let allRows: any[] = [];
  let page = 0;
  let hasMore = true;

  while (hasMore && page < MAX_PAGES) {
    const batchPages: number[] = [];
    for (let i = 0; i < BATCH_SIZE && page + i < MAX_PAGES; i++) {
      batchPages.push(page + i);
    }

    const batchResults = await Promise.all(
      batchPages.map((p) =>
        buildBaseQuery().range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1)
      )
    );

    for (const res of batchResults) {
      if (res.error || !res.data) {
        hasMore = false;
        break;
      }
      allRows.push(...res.data);
      if (res.data.length < PAGE_SIZE) {
        hasMore = false;
        break;
      }
    }

    page += batchPages.length;
  }

  // Helper para resolver el nombre de un equipo usando sheet.json (requiriendo al menos 2 jugadores del equipo)
  const resolveTeam = (tags: string[], fallbackName: string) => {
    const t = getTeamFromTags(tags, 2);
    if (t && t !== "UKN" && t !== "?") return t;
    if (
      fallbackName &&
      fallbackName.toLowerCase() !== "unknown" &&
      fallbackName !== "?" &&
      fallbackName !== "UKN"
    ) {
      return fallbackName;
    }
    return "UKN";
  };

  const getLogo = (teamName: string) => {
    if (!teamName || teamName === "UKN" || teamName === "?") return "/team/default.png";
    const found = allTeams.find((t) => t.name.toLowerCase() === teamName.toLowerCase());
    if (found && found.logoUrl) return found.logoUrl;
    return getTeamLogoUrl(teamName);
  };

  // 1. Filtrar por región si aplica
  if (params.region && params.region.toUpperCase() !== "ALL") {
    const reg = params.region.toUpperCase();
    allRows = allRows.filter((r) => {
      const r1 = (r.average_region_team1 || "").toUpperCase();
      const r2 = (r.average_region_team2 || "").toUpperCase();
      return r1 === reg || r2 === reg;
    });
  }

  // 2. Agrupar filas en Sets (por set_id) y DESCARTAR juegos sin bans
  const setsMap = new Map<string, any[]>();
  for (const row of allRows) {
    if (!row.set_id) continue;

    // REGLA: Los games sueltos sin draft/bans NO se consideran scrim competitiva
    const hasAnyBan = !!(
      row.team1_player1_ban ||
      row.team1_player2_ban ||
      row.team1_player3_ban ||
      row.team2_player1_ban ||
      row.team2_player2_ban ||
      row.team2_player3_ban ||
      row.team1_player1_ban_id ||
      row.team2_player1_ban_id
    );

    if (!hasAnyBan) {
      continue;
    }

    if (!setsMap.has(row.set_id)) {
      setsMap.set(row.set_id, []);
    }
    setsMap.get(row.set_id)!.push(row);
  }

  // 3. Procesar cada set
  interface ProcessedSet {
    setId: string;
    date: string;
    time: string;
    map: string;
    mapId?: number;
    mode: string;
    t1Name: string;
    t2Name: string;
    t1Tags: string[];
    t2Tags: string[];
    scoreT1: number;
    scoreT2: number;
    winner: 1 | 2 | 0;
    games: ScrimGame[];
    allPicksAndBans: Set<string>;
  }

  const normTag = (t: string) => String(t || "").toUpperCase().replace("#", "").trim();

  const processedSets: ProcessedSet[] = [];

  for (const [setId, games] of setsMap.entries()) {
    games.sort((a, b) => (a.set_game_number || 0) - (b.set_game_number || 0) || a.id - b.id);

    const first = games[0];
    const t1Tags = [first.team1_player1_tag, first.team1_player2_tag, first.team1_player3_tag].filter(Boolean);
    const t2Tags = [first.team2_player1_tag, first.team2_player2_tag, first.team2_player3_tag].filter(Boolean);

    const t1Name = resolveTeam(t1Tags, first.team1_name);
    const t2Name = resolveTeam(t2Tags, first.team2_name);

    // Incluir scrims donde AL MENOS UNO de los dos equipos sea Tier S o Tier A
    // (así entran también scrims de equipos Tier S/A contra rosters mixtos, tryouts o UKN)
    const t1Upper = t1Name.toUpperCase();
    const t2Upper = t2Name.toUpperCase();
    const t1IsSA = t1Name !== "UKN" && t1Name !== "?" && tierSAOnlyTeams.has(t1Upper);
    const t2IsSA = t2Name !== "UKN" && t2Name !== "?" && tierSAOnlyTeams.has(t2Upper);
    if (!t1IsSA && !t2IsSA) {
      continue;
    }

    let winsT1 = 0;
    let winsT2 = 0;
    const gameList: ScrimGame[] = [];
    const setPicksBans = new Set<string>();

    for (const g of games) {
      // BO3: primero a 2 victorias. Si ya alguien tenía 2, ignorar cualquier partida extra
      if (winsT1 >= 2 || winsT2 >= 2) {
        continue;
      }

      const t1Won = g.result_team1 === "victory";
      const t2Won = g.result_team2 === "victory";

      if (t1Won) winsT1++;
      else if (t2Won) winsT2++;

      const t1P = [
        {
          id: g.team1_player1_brawler_id ? parseInt(g.team1_player1_brawler_id, 10) : null,
          name: g.team1_player1_brawler || "",
          banId: g.team1_player1_ban_id ? parseInt(g.team1_player1_ban_id, 10) : null,
          banName: g.team1_player1_ban || "",
        },
        {
          id: g.team1_player2_brawler_id ? parseInt(g.team1_player2_brawler_id, 10) : null,
          name: g.team1_player2_brawler || "",
          banId: g.team1_player2_ban_id ? parseInt(g.team1_player2_ban_id, 10) : null,
          banName: g.team1_player2_ban || "",
        },
        {
          id: g.team1_player3_brawler_id ? parseInt(g.team1_player3_brawler_id, 10) : null,
          name: g.team1_player3_brawler || "",
          banId: g.team1_player3_ban_id ? parseInt(g.team1_player3_ban_id, 10) : null,
          banName: g.team1_player3_ban || "",
        },
      ];

      const t2P = [
        {
          id: g.team2_player1_brawler_id ? parseInt(g.team2_player1_brawler_id, 10) : null,
          name: g.team2_player1_brawler || "",
          banId: g.team2_player1_ban_id ? parseInt(g.team2_player1_ban_id, 10) : null,
          banName: g.team2_player1_ban || "",
        },
        {
          id: g.team2_player2_brawler_id ? parseInt(g.team2_player2_brawler_id, 10) : null,
          name: g.team2_player2_brawler || "",
          banId: g.team2_player2_ban_id ? parseInt(g.team2_player2_ban_id, 10) : null,
          banName: g.team2_player2_ban || "",
        },
        {
          id: g.team2_player3_brawler_id ? parseInt(g.team2_player3_brawler_id, 10) : null,
          name: g.team2_player3_brawler || "",
          banId: g.team2_player3_ban_id ? parseInt(g.team2_player3_ban_id, 10) : null,
          banName: g.team2_player3_ban || "",
        },
      ];

      [...t1P, ...t2P].forEach((item) => {
        if (item.name) setPicksBans.add(item.name.toUpperCase());
        if (item.banName) setPicksBans.add(item.banName.toUpperCase());
      });

      gameList.push({
        id: g.id,
        gameNumber: g.set_game_number || gameList.length + 1,
        resultTeam1: g.result_team1 || "draw",
        resultTeam2: g.result_team2 || "draw",
        t1Picks: t1P,
        t2Picks: t2P,
      });
    }

    // Un set competitivo válido debe haber tenido juegos
    if (gameList.length === 0) continue;

    const winner = winsT1 > winsT2 ? 1 : winsT2 > winsT1 ? 2 : 0;

    processedSets.push({
      setId,
      date: first.date,
      time: first.time || "00:00:00",
      map: first.map,
      mapId: first.map_id,
      mode: first.mode,
      t1Name,
      t2Name,
      t1Tags: t1Tags.map(normTag).filter(Boolean),
      t2Tags: t2Tags.map(normTag).filter(Boolean),
      scoreT1: winsT1,
      scoreT2: winsT2,
      winner,
      games: gameList,
      allPicksAndBans: setPicksBans,
    });
  }

  // 4. Calcular el Meta de Top 10 Brawlers para cada fecha considerando ESE DÍA Y LOS 4 DÍAS ANTERIORES (5 días en total)
  // De esta forma la muestra es representativa y precisa para cada momento histórico.
  const dateTop10Meta = new Map<string, { id: number; name: string }[]>();

  // Acumular presencia real (Picks + Bans únicos por partida) por fecha individual
  // Así brawlers perma-baneados como VINCE o THUNDER FROGS entran en el Top 10 Meta aunque casi nunca los dejen abiertos para pickear
  const dateBrawlerCounts = new Map<string, Map<string, { id: number; name: string; count: number }>>();
  for (const r of allRows) {
    if (!r.date) continue;
    if (!dateBrawlerCounts.has(r.date)) {
      dateBrawlerCounts.set(r.date, new Map());
    }
    const dayMap = dateBrawlerCounts.get(r.date)!;

    // 1. Picks
    const bList = [
      { id: r.team1_player1_brawler_id, name: r.team1_player1_brawler },
      { id: r.team1_player2_brawler_id, name: r.team1_player2_brawler },
      { id: r.team1_player3_brawler_id, name: r.team1_player3_brawler },
      { id: r.team2_player1_brawler_id, name: r.team2_player1_brawler },
      { id: r.team2_player2_brawler_id, name: r.team2_player2_brawler },
      { id: r.team2_player3_brawler_id, name: r.team2_player3_brawler },
    ];
    for (const b of bList) {
      if (!b.name) continue;
      const key = b.name.toUpperCase();
      const parsedId = b.id ? parseInt(b.id, 10) : 0;
      if (!dayMap.has(key)) {
        dayMap.set(key, {
          id: parsedId,
          name: key,
          count: 0,
        });
      } else if (!dayMap.get(key)!.id && parsedId) {
        dayMap.get(key)!.id = parsedId;
      }
      dayMap.get(key)!.count += 1;
    }

    // 2. Bans únicos de la partida (presencia real: si está perma-baneado es prioridad de Global Ban)
    const banList = [
      { id: r.team1_player1_ban_id, name: r.team1_player1_ban },
      { id: r.team1_player2_ban_id, name: r.team1_player2_ban },
      { id: r.team1_player3_ban_id, name: r.team1_player3_ban },
      { id: r.team2_player1_ban_id, name: r.team2_player1_ban },
      { id: r.team2_player2_ban_id, name: r.team2_player2_ban },
      { id: r.team2_player3_ban_id, name: r.team2_player3_ban },
    ];
    const seenBansInMatch = new Set<string>();
    for (const ban of banList) {
      if (!ban.name) continue;
      const key = ban.name.toUpperCase();
      if (seenBansInMatch.has(key)) continue;
      seenBansInMatch.add(key);

      const parsedId = ban.id ? parseInt(ban.id, 10) : 0;
      if (!dayMap.has(key)) {
        dayMap.set(key, {
          id: parsedId,
          name: key,
          count: 0,
        });
      } else if (!dayMap.get(key)!.id && parsedId) {
        dayMap.get(key)!.id = parsedId;
      }
      dayMap.get(key)!.count += 1;
    }
  }

  // Helper para sumar conteos de la fecha dt y los 4 días anteriores
  const uniqueDates = Array.from(dateBrawlerCounts.keys());
  for (const targetDate of uniqueDates) {
    const targetDt = new Date(targetDate);
    const windowCounts = new Map<string, { id: number; name: string; count: number }>();

    // Ventana de 5 días: targetDate y 4 días anteriores
    for (let offset = 0; offset <= 4; offset++) {
      const d = new Date(targetDt);
      d.setDate(d.getDate() - offset);
      const dateStr = d.toISOString().split("T")[0];

      if (dateBrawlerCounts.has(dateStr)) {
        const dayMap = dateBrawlerCounts.get(dateStr)!;
        for (const [key, val] of dayMap.entries()) {
          if (!windowCounts.has(key)) {
            windowCounts.set(key, { id: val.id, name: val.name, count: 0 });
          }
          windowCounts.get(key)!.count += val.count;
        }
      }
    }

    const sorted10 = Array.from(windowCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map((x) => ({ id: x.id, name: x.name }));

    dateTop10Meta.set(targetDate, sorted10);
  }

  // 5. Agrupar sets en sesiones de Scrim (Matchups)
  processedSets.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.time.localeCompare(b.time);
  });

  const timeToMinutes = (t: string) => {
    if (!t) return 0;
    const [h, m] = t.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  // Compara si dos lados son el mismo equipo/roster:
  // - Deben coincidir en nombre (si son conocidos) y además compartir >= 2 player tags
  //   (permite 1 sub o cambio de cuenta alt en mitad de scrim, pero separa 2 rosters/tryouts distintos del mismo tag de equipo o UKN)
  const areSameSide = (
    nameA: string,
    tagsA: string[],
    nameB: string,
    tagsB: string[]
  ): boolean => {
    const isUnknownA = nameA === "UKN" || nameA === "?";
    const isUnknownB = nameB === "UKN" || nameB === "?";
    if (isUnknownA !== isUnknownB) return false;
    if (!isUnknownA && nameA !== nameB) return false;

    if (tagsA.length === 0 || tagsB.length === 0) return !isUnknownA;
    const setB = new Set(tagsB);
    const overlap = tagsA.filter((t) => setB.has(t)).length;
    return overlap >= Math.min(2, tagsA.length, tagsB.length);
  };

  const areSameMatchup = (a: ProcessedSet, b: ProcessedSet): boolean => {
    const direct =
      areSameSide(a.t1Name, a.t1Tags, b.t1Name, b.t1Tags) &&
      areSameSide(a.t2Name, a.t2Tags, b.t2Name, b.t2Tags);
    const swapped =
      areSameSide(a.t1Name, a.t1Tags, b.t2Name, b.t2Tags) &&
      areSameSide(a.t2Name, a.t2Tags, b.t1Name, b.t1Tags);
    return direct || swapped;
  };

  const sharesOneSideOnly = (a: ProcessedSet, b: ProcessedSet): boolean => {
    const a1Matches =
      areSameSide(a.t1Name, a.t1Tags, b.t1Name, b.t1Tags) ||
      areSameSide(a.t1Name, a.t1Tags, b.t2Name, b.t2Tags);
    const a2Matches =
      areSameSide(a.t2Name, a.t2Tags, b.t1Name, b.t1Tags) ||
      areSameSide(a.t2Name, a.t2Tags, b.t2Name, b.t2Tags);
    return (a1Matches && !a2Matches) || (!a1Matches && a2Matches);
  };

  const scrimSessions: ProcessedSet[][] = [];
  const visited = new Set<string>();

  for (let i = 0; i < processedSets.length; i++) {
    const setA = processedSets[i];
    if (visited.has(setA.setId)) continue;

    const session: ProcessedSet[] = [setA];
    visited.add(setA.setId);
    let lastSet = setA;
    let lastTime = timeToMinutes(setA.time);

    for (let j = i + 1; j < processedSets.length; j++) {
      const setB = processedSets[j];
      if (visited.has(setB.setId)) continue;
      if (setB.date !== setA.date) break;

      const curTime = timeToMinutes(setB.time);
      // Como processedSets está ordenado cronológicamente por fecha y hora ASC,
      // si han pasado más de 30 minutos desde el último set de esta scrim, se cierra la sesión.
      if (curTime - lastTime > 30) {
        break;
      }

      if (areSameMatchup(lastSet, setB)) {
        session.push(setB);
        visited.add(setB.setId);
        lastSet = setB;
        lastTime = curTime;
      } else if (sharesOneSideOnly(lastSet, setB)) {
        // Uno de los dos equipos ya empezó una scrim contra otro rival -> cerrar esta sesión
        break;
      }
    }

    scrimSessions.push(session);
  }

  // 6. Construir los ScrimMatchups finales
  const matchups: ScrimMatchup[] = [];

  for (let idx = 0; idx < scrimSessions.length; idx++) {
    const session = scrimSessions[idx];
    const firstSet = session[0];

    const team1 = firstSet.t1Name;
    const team2 = firstSet.t2Name;

    let totalScoreT1 = 0;
    let totalScoreT2 = 0;
    const sessionPicksAndBans = new Set<string>();

    const normalizedSets: ScrimSet[] = session.map((st) => {
      st.allPicksAndBans.forEach((b) => sessionPicksAndBans.add(b));

      const isSwapped =
        areSameSide(st.t1Name, st.t1Tags, firstSet.t2Name, firstSet.t2Tags) &&
        areSameSide(st.t2Name, st.t2Tags, firstSet.t1Name, firstSet.t1Tags);

      const scoreT1 = isSwapped ? st.scoreT2 : st.scoreT1;
      const scoreT2 = isSwapped ? st.scoreT1 : st.scoreT2;

      let setWinner: 1 | 2 | 0 = 0;
      if (scoreT1 > scoreT2) {
        setWinner = 1;
        totalScoreT1++;
      } else if (scoreT2 > scoreT1) {
        setWinner = 2;
        totalScoreT2++;
      }

      const adaptedGames: ScrimGame[] = st.games.map((g) => ({
        id: g.id,
        gameNumber: g.gameNumber,
        resultTeam1: isSwapped ? g.resultTeam2 : g.resultTeam1,
        resultTeam2: isSwapped ? g.resultTeam1 : g.resultTeam2,
        t1Picks: isSwapped ? g.t2Picks : g.t1Picks,
        t2Picks: isSwapped ? g.t1Picks : g.t2Picks,
      }));

      return {
        setId: st.setId,
        map: st.map,
        mapId: st.mapId,
        mode: st.mode,
        time: st.time,
        scoreT1,
        scoreT2,
        winner: setWinner,
        games: adaptedGames,
      };
    });

    // PREDICCIÓN DE GLOBAL BANS:
    // Reglas:
    // 1. NO intentar adivinar Global Bans si hay 4 o menos sets (sets <= 4): gbStatus = 'not_enough_sets'.
    // 2. Se toma el Top 10 del meta de ESE día (GLOBAL).
    // 3. Los que no se hayan ni pickeado ni baneado en NINGÚN set son los Global Bans (hasta 4).
    // 4. Si se jugó o baneó TODO el top 10: gbStatus = 'no_gb'.
    let predictedGlobalBans: { id: number; name: string }[] = [];
    let gbStatus: "bans" | "no_gb" | "not_enough_sets" = "not_enough_sets";

    if (normalizedSets.length > 4) {
      const dayTop10 = dateTop10Meta.get(firstSet.date) || [];
      predictedGlobalBans = dayTop10
        .filter((b) => !sessionPicksAndBans.has(b.name.toUpperCase()))
        .slice(0, 4);

      gbStatus = predictedGlobalBans.length > 0 ? "bans" : "no_gb";
    }

    // Detección discreta de Hard Fearless: >=3 sets sin repetir ningún brawler entre sets
    let isFearless = false;
    if (normalizedSets.length >= 3) {
      const seenAcrossSets = new Set<string>();
      let repeated = false;
      let setsWithPicks = 0;
      for (const st of normalizedSets) {
        const repGame = st.games[st.games.length - 1] || st.games[0];
        if (!repGame) continue;
        const setPicks = new Set<string>();
        for (const p of [...repGame.t1Picks, ...repGame.t2Picks]) {
          const key = p.id ? String(p.id) : (p.name || "").trim().toUpperCase();
          if (key) setPicks.add(key);
        }
        if (setPicks.size >= 4) {
          setsWithPicks++;
          for (const k of setPicks) {
            if (seenAcrossSets.has(k)) {
              repeated = true;
              break;
            }
            seenAcrossSets.add(k);
          }
        }
        if (repeated) break;
      }
      isFearless = !repeated && setsWithPicks >= 3;
    }

    matchups.push({
      id: `${firstSet.date}-${team1}-${team2}-${idx}`,
      date: firstSet.date,
      time: firstSet.time,
      team1Name: team1,
      team1Logo: getLogo(team1),
      team2Name: team2,
      team2Logo: getLogo(team2),
      scoreT1: totalScoreT1,
      scoreT2: totalScoreT2,
      sets: normalizedSets,
      predictedGlobalBans,
      gbStatus,
      isFearless,
    });
  }

  // Filtrar si el usuario seleccionó un equipo
  let filteredMatchups = matchups;
  if (params.team && params.team.toUpperCase() !== "ALL") {
    const sel = params.team.toUpperCase();
    filteredMatchups = matchups.filter(
      (m) => m.team1Name.toUpperCase() === sel || m.team2Name.toUpperCase() === sel
    );
  }

  filteredMatchups.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.time.localeCompare(a.time);
  });

  // 7. Calcular Most Active y Modes Played
  const activeTeamsMap = new Map<string, { sets: number; wins: number; losses: number }>();
  const modesMap = new Map<string, number>();
  let totalSetsCount = 0;

  for (const m of filteredMatchups) {
    for (const s of m.sets) {
      totalSetsCount++;
      const mMode = s.mode || "other";
      modesMap.set(mMode, (modesMap.get(mMode) || 0) + 1);

      if (m.team1Name && m.team1Name !== "UKN" && m.team1Name !== "?" && tierSAOnlyTeams.has(m.team1Name.toUpperCase())) {
        if (!activeTeamsMap.has(m.team1Name)) {
          activeTeamsMap.set(m.team1Name, { sets: 0, wins: 0, losses: 0 });
        }
        const st = activeTeamsMap.get(m.team1Name)!;
        st.sets++;
        if (s.winner === 1) st.wins++;
        else if (s.winner === 2) st.losses++;
      }

      if (m.team2Name && m.team2Name !== "UKN" && m.team2Name !== "?" && tierSAOnlyTeams.has(m.team2Name.toUpperCase())) {
        if (!activeTeamsMap.has(m.team2Name)) {
          activeTeamsMap.set(m.team2Name, { sets: 0, wins: 0, losses: 0 });
        }
        const st = activeTeamsMap.get(m.team2Name)!;
        st.sets++;
        if (s.winner === 2) st.wins++;
        else if (s.winner === 1) st.losses++;
      }
    }
  }

  const mostActive: MostActiveTeam[] = Array.from(activeTeamsMap.entries())
    .map(([name, stat]) => ({
      name,
      logo: getLogo(name),
      sets: stat.sets,
      wins: stat.wins,
      losses: stat.losses,
    }))
    .sort((a, b) => b.sets - a.sets || b.wins - a.wins);

  const modesPlayed: ModeCount[] = Array.from(modesMap.entries())
    .map(([mode, count]) => {
      const cfg = MODE_CONFIG[mode] || {
        label: mode.charAt(0).toUpperCase() + mode.slice(1),
        iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000000.png",
      };
      return {
        mode,
        label: cfg.label,
        iconUrl: cfg.iconUrl,
        count,
      };
    })
    .sort((a, b) => b.count - a.count);

  return {
    matchups: filteredMatchups,
    mostActive,
    modesPlayed,
    totalSets: totalSetsCount,
    totalTeams: activeTeamsMap.size,
    totalMatchups: filteredMatchups.length,
  };
}
