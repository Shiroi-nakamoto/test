"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "@/lib/i18n";
import {
  Download,
  Filter,
  ToggleLeft,
  ToggleRight,
  Printer,
  Edit3,
  Sun,
  Moon,
} from "lucide-react";
import { toPng } from "html-to-image";
import { getAllTeams, getAllPlayers, getTeamLogoUrl, Team } from "@/lib/teams";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import { fetchRawTeamRows, resolveOurSide, sidePicks, RawRow, normTag } from "@/lib/analytics/teamDeepDive";
import { getAllBrawlers, SimpleBrawler } from "@/lib/brawlers";
import type { Map as MapType, MatchupStats } from "@/types/brawlers";
import MapSelector from "@/components/analytics/MapSelector";
import TeamSelector from "@/components/analytics/TeamSelector";
import TimeRangeControl, { TimeRangeValue } from "@/components/analytics/TimeRangeControl";
import RankedStatsTable from "@/components/analytics/RankedStatsTable";
import BrawlerSelectModal from "@/components/analytics/BrawlerSelectModal";
import { supabase } from "@/lib/supabaseClient";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";

// Sin región CN: EMEA, NA, SA, APAC y ALL
const REGIONS = ["ALL", "EMEA", "NA", "SA", "APAC"];

const DEFAULT_TIME_RANGE: TimeRangeValue = {
  mode: "days",
  days: "0", // Default ALL para garantizar datos en todas las regiones competitivas
  startDate: "",
  endDate: "",
};

// Caché en memoria (3 min) para evitar re-paginar miles de filas al tocar Global Bans o volver a /matches
const MATCHES_MAP_CACHE_TTL_MS = 3 * 60 * 1000;
const MATCHES_MAP_CACHE_MAX = 30;
const matchesMapRowsCache = new Map<string, { data: any[]; timestamp: number }>();

function daysFromRange(range: TimeRangeValue): number | undefined {
  if (range.mode !== "days") return undefined;
  const n = parseInt(range.days, 10);
  return n > 0 ? n : undefined;
}

export default function MatchesPage() {
  const { t, L } = useTranslation();
  const { hiddenMaps, isInitialized: isFiltersInitialized } = useAnalyticsFilters();
  // Static datasets
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [allMaps, setAllMaps] = useState<MapType[]>([]);
  const [allBrawlers, setAllBrawlers] = useState<SimpleBrawler[]>([]);
  const playerRegionMapRef = useRef<Map<string, string>>(new Map());

  // Consola de filtros
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRangeValue>(DEFAULT_TIME_RANGE);
  const [gameMode, setGameMode] = useState<"game" | "set">("set"); // Default SET
  const [secondaryView, setSecondaryView] = useState<"pairs" | "bans">("pairs");

  // Bans State
  // 4 Global Bans
  const [globalBans, setGlobalBans] = useState<(number | null)[]>([null, null, null, null]);
  // 3 FP bans
  const [fpBans, setFpBans] = useState<(number | null)[]>([null, null, null]);
  // 3 LP bans
  const [lpBans, setLpBans] = useState<(number | null)[]>([null, null, null]);

  // Modal ban selector state
  const [activeBanSlot, setActiveBanSlot] = useState<{
    type: "global" | "fp" | "lp";
    index: number;
    title: string;
  } | null>(null);

  // Notes state
  const [notes, setNotes] = useState<string>("");
  const [printableWhiteTheme, setPrintableWhiteTheme] = useState<boolean>(false);

  // Loading states
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isLoadingStats, setIsLoadingStats] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Data states
  // 1. Team picks
  const [teamPicks, setTeamPicks] = useState<MatchupStats[]>([]);
  const [teamTotalGames, setTeamTotalGames] = useState<number>(0);
  // 2. Team pairs & Team bans
  const [teamPairs, setTeamPairs] = useState<MatchupStats[]>([]);
  const [teamBans, setTeamBans] = useState<MatchupStats[]>([]);
  const [totalMatchesWithBans, setTotalMatchesWithBans] = useState<number>(0);
  // 3. Map top picks (1-30)
  const [mapPicksCol1, setMapPicksCol1] = useState<MatchupStats[]>([]);
  const [mapPicksCol2, setMapPicksCol2] = useState<MatchupStats[]>([]);
  const [mapTotalMatches, setMapTotalMatches] = useState<number>(0);

  // Ref for capture
  const printableAreaRef = useRef<HTMLDivElement>(null);

  // Load initial static datasets and restore saved selections
  useEffect(() => {
    if (!isFiltersInitialized) return;
    async function init() {
      setIsInitializing(true);
      const teams = getAllTeams();
      const maps = await getAvailableMaps();
      const brawlers = getAllBrawlers();
      const players = getAllPlayers();
      const firstVisibleMap =
        maps.find((m) => !hiddenMaps.includes(m.id.toString())) ||
        maps[0] ||
        null;

      // Construir mapa rápido tag -> region
      const pMap = new Map<string, string>();
      players.forEach((p) => {
        if (p.TAG && p.REGION) {
          pMap.set(p.TAG.toUpperCase().replace("#", "").trim(), p.REGION.toUpperCase().trim());
        }
      });
      playerRegionMapRef.current = pMap;

      setAllTeams(teams);
      setAllMaps(maps);
      setAllBrawlers(brawlers);

      // Restore persisted state if still within inactivity TTL
      const saved = loadDashboardState<{
        teamName: string | null;
        mapId: number | "all" | null;
        region: string;
        timeRange: TimeRangeValue;
        gameMode: "game" | "set";
        secondaryView: "pairs" | "bans";
        notes: string;
        printableWhiteTheme: boolean;
        globalBans: (number | null)[];
        fpBans: (number | null)[];
        lpBans: (number | null)[];
      }>("matches");

      if (saved) {
        if (saved.region) setSelectedRegion(saved.region);
        if (saved.teamName) {
          const foundTeam = teams.find((t) => t.name === saved.teamName);
          setSelectedTeam(foundTeam || teams[0] || null);
        } else if (teams.length > 0) {
          setSelectedTeam(teams[0]);
        }

        if (saved.mapId === "all" || saved.mapId === null) {
          setSelectedMap(null);
        } else if (saved.mapId) {
          const foundMap = maps.find((m) => m.id === saved.mapId);
          setSelectedMap(foundMap || firstVisibleMap);
        } else {
          setSelectedMap(firstVisibleMap);
        }

        if (saved.timeRange) setTimeRange(saved.timeRange);
        if (saved.gameMode === "game" || saved.gameMode === "set") setGameMode(saved.gameMode);
        if (saved.secondaryView === "pairs" || saved.secondaryView === "bans") setSecondaryView(saved.secondaryView);
        if (typeof saved.notes === "string") setNotes(saved.notes);
        if (typeof saved.printableWhiteTheme === "boolean") setPrintableWhiteTheme(saved.printableWhiteTheme);
        if (Array.isArray(saved.globalBans)) setGlobalBans(saved.globalBans);
        if (Array.isArray(saved.fpBans)) setFpBans(saved.fpBans);
        if (Array.isArray(saved.lpBans)) setLpBans(saved.lpBans);
      } else {
        if (teams.length > 0) setSelectedTeam(teams[0]);
        setSelectedMap(firstVisibleMap);
      }

      setIsInitializing(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFiltersInitialized]);

  // Persist Matches dashboard state with inactivity TTL
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("matches", {
      teamName: selectedTeam?.name ?? null,
      mapId: selectedMap ? selectedMap.id : "all",
      region: selectedRegion,
      timeRange,
      gameMode,
      secondaryView,
      notes,
      printableWhiteTheme,
      globalBans,
      fpBans,
      lpBans,
    });
  }, [
    isInitializing,
    selectedTeam,
    selectedMap,
    selectedRegion,
    timeRange,
    gameMode,
    secondaryView,
    notes,
    printableWhiteTheme,
    globalBans,
    fpBans,
    lpBans,
  ]);

  // Fetch analytics data
  const fetchData = useCallback(async () => {
    if (isInitializing) return;
    setIsLoadingStats(true);

    try {
      const days = daysFromRange(timeRange);
      const isCustom = timeRange.mode === "custom";
      const startDate = isCustom ? timeRange.startDate : undefined;
      const endDate = isCustom ? timeRange.endDate || undefined : undefined;
      const decisiveOnly = gameMode === "set";

      // Global bans activos
      const activeGlobalBanIds = new Set(
        globalBans.filter((id): id is number => id !== null && !isNaN(id))
      );

      // Comprobador: si un set/partida tiene >= 2 brawlers global baneados, se descarta
      const hasAtLeastTwoGlobalBans = (row: any): boolean => {
        if (activeGlobalBanIds.size < 2) return false;
        const brawlerIds = [
          parseInt(row.team1_player1_brawler_id),
          parseInt(row.team1_player2_brawler_id),
          parseInt(row.team1_player3_brawler_id),
          parseInt(row.team2_player1_brawler_id),
          parseInt(row.team2_player2_brawler_id),
          parseInt(row.team2_player3_brawler_id),
        ];
        let bannedCount = 0;
        for (const bid of brawlerIds) {
          if (!isNaN(bid) && activeGlobalBanIds.has(bid)) {
            bannedCount++;
            if (bannedCount >= 2) return true;
          }
        }
        return false;
      };

      // =========================================================================
      // 1. MAP DATA: PAGINACIÓN COMPLETA CON CACHÉ EN MEMORIA (3 MIN)
      // =========================================================================
      const mapCacheKey = JSON.stringify({
        map: selectedMap ? selectedMap.name.toLowerCase() : "all",
        region: selectedRegion || "ALL",
        days: startDate || endDate ? null : (days ?? 0),
        startDate: startDate || null,
        endDate: endDate || null,
        decisiveOnly,
      });

      const cachedMapEntry = matchesMapRowsCache.get(mapCacheKey);
      let rawMapMatches: any[];

      if (cachedMapEntry && Date.now() - cachedMapEntry.timestamp < MATCHES_MAP_CACHE_TTL_MS) {
        rawMapMatches = cachedMapEntry.data;
      } else {
        const buildMapQuery = () => {
          let mapQuery = supabase
            .from("DATABS")
            .select(
              "team1_player1_brawler_id, team1_player1_brawler, team1_player2_brawler_id, team1_player2_brawler, team1_player3_brawler_id, team1_player3_brawler, team2_player1_brawler_id, team2_player1_brawler, team2_player2_brawler_id, team2_player2_brawler, team2_player3_brawler_id, team2_player3_brawler, result_team1, date"
            )
            .in("type", ["scrim", "tournament"])
            .order("date", { ascending: false });

          if (selectedMap && selectedMap.name.toLowerCase() !== "all") {
            mapQuery = mapQuery.eq("map", selectedMap.name);
          }
          if (decisiveOnly) {
            mapQuery = mapQuery.eq("is_decisive_game", true);
          }
          if (selectedRegion && selectedRegion !== "ALL") {
            mapQuery = mapQuery.or(
              `average_region_team1.ilike.${selectedRegion},average_region_team2.ilike.${selectedRegion}`
            );
          }
          if (startDate || endDate) {
            if (startDate) mapQuery = mapQuery.gte("date", startDate);
            if (endDate) mapQuery = mapQuery.lte("date", endDate);
          } else if (typeof days === "number" && days > 0) {
            const d = new Date();
            d.setDate(d.getDate() - days);
            mapQuery = mapQuery.gte("date", d.toISOString().split("T")[0]);
          }
          return mapQuery;
        };

        // Paginación en lotes paralelos de 3 páginas (hasta 10,000 filas)
        const PAGE_SIZE = 1000;
        const MAX_PAGES = 10;
        const BATCH_SIZE = 3;
        let matchesA: any[] = [];
        let page = 0;
        let hasMore = true;
        while (hasMore && page < MAX_PAGES) {
          const batchPages: number[] = [];
          for (let i = 0; i < BATCH_SIZE && page + i < MAX_PAGES; i++) {
            batchPages.push(page + i);
          }
          const batchResults = await Promise.all(
            batchPages.map((p) =>
              buildMapQuery().range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1)
            )
          );
          for (const { data, error } of batchResults) {
            if (error || !data) {
              hasMore = false;
              break;
            }
            matchesA.push(...data);
            if (data.length < PAGE_SIZE) {
              hasMore = false;
              break;
            }
          }
          page += batchPages.length;
        }

        let matchesB: any[] = [];
        if (selectedRegion && selectedRegion !== "ALL") {
          let qB = supabase
            .from("DATABS")
            .select(
              "team1_player1_brawler_id, team1_player1_brawler, team1_player2_brawler_id, team1_player2_brawler, team1_player3_brawler_id, team1_player3_brawler, team2_player1_brawler_id, team2_player1_brawler, team2_player2_brawler_id, team2_player2_brawler, team2_player3_brawler_id, team2_player3_brawler, result_team1, date, team1_player1_tag, team1_player2_tag, team1_player3_tag, team2_player1_tag, team2_player2_tag, team2_player3_tag"
            )
            .in("type", ["scrim", "tournament"])
            .or(
              "average_region_team1.ilike.unknown,average_region_team2.ilike.unknown,average_region_team1.is.null,average_region_team2.is.null"
            )
            .order("date", { ascending: false });

          if (selectedMap && selectedMap.name.toLowerCase() !== "all") {
            qB = qB.eq("map", selectedMap.name);
          }
          if (decisiveOnly) {
            qB = qB.eq("is_decisive_game", true);
          }
          if (startDate || endDate) {
            if (startDate) qB = qB.gte("date", startDate);
            if (endDate) qB = qB.lte("date", endDate);
          } else if (typeof days === "number" && days > 0) {
            const d = new Date();
            d.setDate(d.getDate() - days);
            qB = qB.gte("date", d.toISOString().split("T")[0]);
          }
          const resB = await qB.limit(800);
          if (resB.data) {
            const pMap = playerRegionMapRef.current;
            matchesB = resB.data.filter((r: any) => {
              const tags = [
                r.team1_player1_tag,
                r.team1_player2_tag,
                r.team1_player3_tag,
                r.team2_player1_tag,
                r.team2_player2_tag,
                r.team2_player3_tag,
              ];
              return tags.some(
                (t) => t && pMap.get(t.toUpperCase().replace("#", "").trim()) === selectedRegion.toUpperCase()
              );
            });
          }
        }

        rawMapMatches = [...matchesA, ...matchesB];
        if (matchesMapRowsCache.size >= MATCHES_MAP_CACHE_MAX) {
          const oldestKey = matchesMapRowsCache.keys().next().value;
          if (oldestKey !== undefined) matchesMapRowsCache.delete(oldestKey);
        }
        matchesMapRowsCache.set(mapCacheKey, { data: rawMapMatches, timestamp: Date.now() });
      }

      // Combinar partidas y aplicar filtro de global bans
      const allMapMatches = rawMapMatches.filter((m) => !hasAtLeastTwoGlobalBans(m));

      // Agregar stats de brawlers del mapa
      const brawlerStatsMap = new Map<number, { name: string; games: number; wins: number }>();
      for (const m of allMapMatches) {
        const t1Won = m.result_team1 === "victory";
        const t2Won = !t1Won;

        const addBrawlerPick = (bId: any, bName: string, won: boolean) => {
          const id = parseInt(bId);
          if (isNaN(id)) return;
          if (!brawlerStatsMap.has(id)) {
            brawlerStatsMap.set(id, { name: bName, games: 0, wins: 0 });
          }
          const s = brawlerStatsMap.get(id)!;
          s.games += 1;
          if (won) s.wins += 1;
        };

        addBrawlerPick(m.team1_player1_brawler_id, m.team1_player1_brawler, t1Won);
        addBrawlerPick(m.team1_player2_brawler_id, m.team1_player2_brawler, t1Won);
        addBrawlerPick(m.team1_player3_brawler_id, m.team1_player3_brawler, t1Won);
        addBrawlerPick(m.team2_player1_brawler_id, m.team2_player1_brawler, t2Won);
        addBrawlerPick(m.team2_player2_brawler_id, m.team2_player2_brawler, t2Won);
        addBrawlerPick(m.team2_player3_brawler_id, m.team2_player3_brawler, t2Won);
      }

      setMapTotalMatches(allMapMatches.length);

      const mapRankings: MatchupStats[] = Array.from(brawlerStatsMap.entries())
        .map(([id, st]) => {
          const wr = st.games > 0 ? (st.wins / st.games) * 100 : 0;
          return {
            brawlerId: id,
            brawlerName: st.name,
            games: st.games,
            wins: st.wins,
            losses: st.games - st.wins,
            winRate: wr,
            trend: "stable" as const,
            change: 0,
          };
        })
        .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

      setMapPicksCol1(mapRankings.slice(0, 15));
      setMapPicksCol2(mapRankings.slice(15, 30));

      // =========================================================================
      // 2. TEAM DATA: FETCH DIRECTO DE FILAS CRUDAS DEL EQUIPO
      // =========================================================================
      if (selectedTeam) {
        const teamPlayerTags = selectedTeam.players
          .map((p) => p.TAG)
          .filter((t) => t && t.trim() !== "");

        const rawRows = await fetchRawTeamRows({
          playerTags: teamPlayerTags,
          mapName: selectedMap?.name || "all",
          days,
          startDate,
          endDate,
          region: "ALL", // El equipo puede haber jugado contra cualquiera
          decisiveOnly,
        });

        // Filtrar partidas del equipo aplicando la regla de global bans
        const validTeamRows = rawRows.filter((r) => !hasAtLeastTwoGlobalBans(r));

        const normalizedTags = teamPlayerTags.map(normTag).filter(Boolean);
        const teamBrawlersMap = new Map<number, { name: string; games: number; wins: number }>();
        const teamPairsMap = new Map<
          string,
          { brawlerIds: number[]; brawlerNames: string[]; games: number; wins: number }
        >();
        const teamBansMap = new Map<number, { name: string; bans: number; wins: number }>();
        let validTeamSetsCount = 0;
        let setsWithBansCount = 0;

        for (const row of validTeamRows) {
          const side = resolveOurSide(row, normalizedTags);
          if (!side) continue;

          validTeamSetsCount++;
          const won =
            side === "team1"
              ? row.result_team1 === "victory"
              : row.result_team2 === "victory";

          const picks = sidePicks(row, side);

          // Most Picked
          for (const pick of picks) {
            if (pick.id === null) continue;
            if (!teamBrawlersMap.has(pick.id)) {
              teamBrawlersMap.set(pick.id, { name: pick.name, games: 0, wins: 0 });
            }
            const stat = teamBrawlersMap.get(pick.id)!;
            stat.games += 1;
            if (won) stat.wins += 1;
          }

          // Team Pairs
          if (secondaryView === "pairs" && picks.length >= 2) {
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
                const pairStat = teamPairsMap.get(key);
                if (pairStat) {
                  pairStat.games += 1;
                  if (won) pairStat.wins += 1;
                } else {
                  teamPairsMap.set(key, {
                    brawlerIds: [lowId, highId],
                    brawlerNames: [lowName, highName],
                    games: 1,
                    wins: won ? 1 : 0,
                  });
                }
              }
            }
          }

          // Team Bans (Bans del equipo oponente / rival frente a este equipo)
          if (secondaryView === "bans") {
            const oppSide = side === "team1" ? "team2" : "team1";
            const won =
              side === "team1"
                ? row.result_team1 === "victory"
                : row.result_team2 === "victory";

            const banSlots = [
              {
                id: (row as any)[`${oppSide}_player1_ban_id`],
                name: (row as any)[`${oppSide}_player1_ban`],
              },
              {
                id: (row as any)[`${oppSide}_player2_ban_id`],
                name: (row as any)[`${oppSide}_player2_ban`],
              },
              {
                id: (row as any)[`${oppSide}_player3_ban_id`],
                name: (row as any)[`${oppSide}_player3_ban`],
              },
            ];

            const validBansInMatch = banSlots.filter(
              (b) => b.name && b.name.toLowerCase() !== "none" && b.name.toLowerCase() !== "unknown"
            );

            if (validBansInMatch.length > 0) {
              setsWithBansCount++;
              for (const b of validBansInMatch) {
                const bId = b.id ? parseInt(b.id, 10) : null;
                const brawlerFound = bId
                  ? allBrawlers.find((br) => br.id === bId)
                  : allBrawlers.find((br) => br.name.toUpperCase() === b.name.toUpperCase());
                const finalId = brawlerFound ? brawlerFound.id : bId || 0;
                const finalName = brawlerFound ? brawlerFound.name : b.name;

                if (!teamBansMap.has(finalId)) {
                  teamBansMap.set(finalId, { name: finalName, bans: 0, wins: 0 });
                }
                const banStat = teamBansMap.get(finalId)!;
                banStat.bans += 1;
                if (won) banStat.wins += 1;
              }
            }
          }
        }

        setTeamTotalGames(validTeamSetsCount);
        setTotalMatchesWithBans(setsWithBansCount);

        const processedTeamPicks: MatchupStats[] = Array.from(teamBrawlersMap.entries())
          .map(([id, st]) => ({
            brawlerId: id,
            brawlerName: st.name,
            games: st.games,
            wins: st.wins,
            losses: st.games - st.wins,
            winRate: st.games > 0 ? (st.wins / st.games) * 100 : 0,
            trend: "stable" as const,
            change: 0,
          }))
          .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

        setTeamPicks(processedTeamPicks);

        if (secondaryView === "pairs") {
          const processedTeamPairs: MatchupStats[] = Array.from(teamPairsMap.values())
            .map((p) => ({
              brawlerId: p.brawlerIds[0],
              brawlerName: `${p.brawlerNames[0]} + ${p.brawlerNames[1]}`,
              brawlerIds: p.brawlerIds,
              brawlerNames: p.brawlerNames,
              games: p.games,
              wins: p.wins,
              losses: p.games - p.wins,
              winRate: p.games > 0 ? (p.wins / p.games) * 100 : 0,
              trend: "stable" as const,
              change: 0,
            }))
            .sort((a, b) => b.games - a.games || b.winRate - a.winRate);

          setTeamPairs(processedTeamPairs);
          setTeamBans([]);
        } else {
          // secondaryView === "bans"
          const processedTeamBans: MatchupStats[] = Array.from(teamBansMap.entries())
            .map(([id, st]: [number, any]) => {
              const realWinRate = st.bans > 0 ? (st.wins / st.bans) * 100 : 0;
              return {
                brawlerId: id,
                brawlerName: st.name,
                games: st.bans, // cantidad de bans
                wins: st.wins,
                losses: st.bans - st.wins,
                winRate: realWinRate, // win rate real de las partidas cuando está baneado
                trend: "stable" as const,
                change: 0,
              };
            })
            .sort((a, b) => b.games - a.games);

          setTeamBans(processedTeamBans);
          setTeamPairs([]);
        }
      } else {
        setTeamPicks([]);
        setTeamPairs([]);
        setTeamBans([]);
        setTeamTotalGames(0);
        setTotalMatchesWithBans(0);
      }
    } catch (err) {
      console.error("Error loading match print dashboard data:", err);
    } finally {
      setIsLoadingStats(false);
    }
  }, [
    isInitializing,
    selectedTeam,
    selectedMap,
    selectedRegion,
    timeRange,
    gameMode,
    secondaryView,
    globalBans,
    allBrawlers,
  ]);

  useEffect(() => {
    if (!isInitializing) {
      fetchData();
    }
  }, [fetchData, isInitializing]);

  // Handle Ban Slot Selection
  const handleOpenBanModal = (type: "global" | "fp" | "lp", index: number, title: string) => {
    setActiveBanSlot({ type, index, title });
  };

  const handleSelectBanBrawler = (brawlerId: number | null) => {
    if (!activeBanSlot) return;
    const { type, index } = activeBanSlot;

    if (type === "global") {
      setGlobalBans((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    } else if (type === "fp") {
      setFpBans((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    } else if (type === "lp") {
      setLpBans((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    }
    setActiveBanSlot(null);
  };

  // Export to Image (A4 Landscape, sin bordes recortados)
  const handleDownloadImage = async () => {
    if (!printableAreaRef.current) return;
    setIsExporting(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 300));

      const dataUrl = await toPng(printableAreaRef.current, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: "#070a0f",
        width: 1340,
      });

      const teamName = selectedTeam?.name.replace(/[^a-zA-Z0-9_-]/g, "_") || "Team";
      const mapName = selectedMap?.name.replace(/[^a-zA-Z0-9_-]/g, "_") || "Map";
      const filename = `MATCH_VS_${teamName}_${mapName}.png`;

      const link = document.createElement("a");
      link.download = filename;
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error("Failed to export match image:", error);
      alert("Error al descargar la imagen. Inténtalo de nuevo.");
    } finally {
      setIsExporting(false);
    }
  };

  const getBrawler = (id: number | null) => {
    if (!id) return null;
    return allBrawlers.find((b) => b.id === id);
  };

  const allSelectedBanIds = new Set<number>(
    [...globalBans, ...fpBans, ...lpBans].filter((id): id is number => id !== null)
  );

  return (
    <div className="flex flex-col gap-5 w-full pb-16">
      {/* =========================================================================
          CONTROLS CONSOLE (FILTERS BAR)
         ========================================================================= */}
      <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-primary" />
            <h1 className="text-lg font-black uppercase tracking-wider text-white">
              {t("matches.consoleTitle")}
            </h1>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleDownloadImage}
              disabled={isExporting}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-black text-xs font-black transition-all shadow-lg shadow-primary/25 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? t("matches.generatingImage") : t("matches.downloadA4")}</span>
            </button>
          </div>
        </div>

        {/* Filter controls row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* 1. Game / Set Mode */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
              {t("common.mode")}
            </label>
            <div className="flex rounded-xl p-1 border border-white/10 bg-black/40 h-10 items-center">
              {(["game", "set"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setGameMode(mode)}
                  className={`flex-1 h-full text-[10px] font-black rounded-lg transition-all uppercase ${
                    gameMode === mode
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-sm border border-[var(--filter-active-border)]"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {mode === "game" ? t("common.gameMode") : `${t("common.setMode")} ★`}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Region (Sin CN) */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
              {L("Region", "リージョン")}
            </label>
            <div className="flex rounded-xl p-1 border border-white/10 bg-black/40 h-10 items-center">
              {REGIONS.map((r) => (
                <button
                  key={r}
                  onClick={() => setSelectedRegion(r)}
                  className={`flex-1 h-full text-[10px] font-black rounded-lg transition-all uppercase ${
                    selectedRegion === r
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-sm border border-[var(--filter-active-border)]"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Team Selector (Muestra todos los equipos independientemente de la región seleccionada) */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
              {L("Team", "チーム")} ({allTeams.length})
            </label>
            <TeamSelector
              teams={allTeams}
              selectedTeam={selectedTeam}
              onSelectTeam={(t) => setSelectedTeam(t)}
              variant="compact"
            />
          </div>

          {/* 4. Map Selector */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
              {L("Map", "マップ")} ({allMaps.length})
            </label>
            <MapSelector
              maps={allMaps}
              selectedMap={selectedMap}
              onSelectMap={(m) => setSelectedMap(m)}
              variant="compact"
            />
          </div>

          {/* 5. Date / Time Range */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
              {L("Date Range", "集計期間")}
            </label>
            <TimeRangeControl value={timeRange} onChange={setTimeRange} />
          </div>

          {/* 6. Pairs / Bans Selector Toggle */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-black uppercase text-gray-400 tracking-wider">
              {L("Secondary View", "サブ表示")}
            </label>
            <div className="flex rounded-xl p-1 border border-white/10 bg-black/40 h-10 items-center">
              <button
                onClick={() => setSecondaryView("pairs")}
                className={`flex-1 h-full text-[10px] font-black rounded-lg transition-all uppercase ${
                  secondaryView === "pairs"
                    ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-sm border border-[var(--filter-active-border)]"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {L("PAIRS", "デュオ")}
              </button>
              <button
                onClick={() => setSecondaryView("bans")}
                className={`flex-1 h-full text-[10px] font-black rounded-lg transition-all uppercase ${
                  secondaryView === "bans"
                    ? "bg-red-500/20 text-red-400 shadow-sm border border-red-500/40 font-black"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {L("BANS", "BAN")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          PRINTABLE & CAPTURABLE A4 CANVAS AREA
         ========================================================================= */}
      <div className="w-full overflow-x-auto bg-[#070a0f] p-4 rounded-xl border border-white/10 flex justify-center">
        <div
          ref={printableAreaRef}
          id="matches-printable-a4"
          className="bg-[#0c1017] text-white p-5 rounded-xl border border-white/10 flex flex-col justify-between shadow-2xl"
          style={{
            width: "1340px",
            minHeight: "820px",
            boxSizing: "border-box",
          }}
        >
          {/* HEADER: GLOBAL BANS (TOP LEFT) & MATCH VS TEAM - MAP (TOP CENTER/RIGHT) */}
          <div className="grid grid-cols-[320px_1fr] items-center gap-6 pb-4 border-b border-gray-800/80">
            {/* Top Left: 4 Global Bans */}
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-black tracking-widest text-gray-400 uppercase">
                {L("GLOBAL BANS (4)", "グローバルBAN (4)")}
              </span>
              <div className="flex items-center gap-2">
                {globalBans.map((banId, idx) => {
                  const brawler = getBrawler(banId);
                  const isRed = idx >= 2;
                  return (
                    <button
                      key={idx}
                      onClick={() =>
                        handleOpenBanModal("global", idx, L(`Select Global Ban #${idx + 1}`, `グローバルBAN #${idx + 1} を選択`))
                      }
                      className={`relative w-14 h-14 rounded-xl border-2 transition-all flex items-center justify-center overflow-hidden group ${
                        brawler
                          ? isRed
                            ? "border-red-500/80 bg-red-950/40 shadow-[0_0_10px_rgba(239,68,68,0.25)]"
                            : "border-blue-500/80 bg-blue-950/40 shadow-[0_0_10px_rgba(59,130,246,0.25)]"
                          : "border-dashed border-gray-700 bg-gray-900/60 hover:border-primary/60"
                      }`}
                      title={brawler ? brawler.name : L("Click to select Global Ban", "クリックしてグローバルBANを選択")}
                    >
                      {brawler ? (
                        <>
                          <img
                            src={`/brawlers/${brawler.id}.png`}
                            alt={brawler.name}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "/brawlers/default.png";
                            }}
                          />
                          <div className="absolute inset-0 bg-red-900/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <span className="text-[9px] font-black text-white px-1 py-0.5 rounded bg-black/80">
                              {L("CHANGE", "変更")}
                            </span>
                          </div>
                          <div className="absolute top-1/2 left-0 right-0 h-[2px] bg-red-500 -rotate-45 pointer-events-none opacity-80" />
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-gray-500">
                          <span className="text-xs font-black text-gray-600">#{idx + 1}</span>
                          <span className="text-[8px] uppercase tracking-tight text-gray-500">
                            BAN
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Top Center / Right: MATCH VS [TEAM LOGO] [TEAM NAME] - [MAP NAME] */}
            <div className="flex items-center justify-end gap-5">
              <div className="flex items-center gap-4 text-right">
                <div className="flex flex-col items-end">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-black text-gray-400 uppercase tracking-tight">
                      {L("MATCH VS", "対戦 VS")}
                    </span>
                    <span className="text-3xl font-black text-white uppercase tracking-tighter drop-shadow-md">
                      {selectedTeam?.name || L("ANY TEAM", "全チーム")}
                    </span>
                    {selectedTeam && (
                      <div className="w-12 h-12 rounded-xl bg-gray-900 border border-primary/30 p-1 flex items-center justify-center overflow-hidden shadow-lg">
                        <img
                          src={
                            selectedTeam.logoUrl || getTeamLogoUrl(selectedTeam.name)
                          }
                          alt={selectedTeam.name}
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = "/team/default.png";
                          }}
                        />
                      </div>
                    )}
                    <span className="text-2xl font-black text-primary px-1">-</span>
                    <span className="text-3xl font-black text-primary uppercase tracking-tighter drop-shadow-md">
                      {selectedMap?.name || L("ALL MAPS", "全マップ")}
                    </span>
                    <div className="w-12 h-12 rounded-xl bg-gray-900 border border-primary/30 overflow-hidden shadow-lg">
                      <img
                        src={
                          selectedMap && selectedMap.name.toLowerCase().trim() !== "all"
                            ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
                            : "/maps/all.png"
                        }
                        alt={selectedMap ? selectedMap.name : "All Maps"}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = "/maps/all.png";
                        }}
                      />
                    </div>

                    {/* Toggle Light/Print Theme for Bans & Notes Column */}
                    <button
                      type="button"
                      onClick={() => setPrintableWhiteTheme((prev) => !prev)}
                      title={
                        printableWhiteTheme
                          ? L("Switch back to dark notes/bans", "メモ・BAN欄をダーク表示に戻す")
                          : L("Switch notes/bans to light theme for writing with blue pen", "印刷・書き込み用にメモ・BAN欄を白背景に切り替え")
                      }
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-black uppercase tracking-wider transition-all ml-2 shadow-sm ${
                        printableWhiteTheme
                          ? "bg-white text-gray-900 border-white shadow-[0_0_15px_rgba(255,255,255,0.4)]"
                          : "bg-gray-900/90 hover:bg-gray-800 text-gray-300 border-gray-700 hover:text-white"
                      }`}
                    >
                      {printableWhiteTheme ? (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-500" />
                          <span>{L("PRINT LIGHT", "印刷用ライト")}</span>
                        </>
                      ) : (
                        <>
                          <Moon className="w-3.5 h-3.5 text-gray-400" />
                          <span>{L("PRINT LIGHT", "印刷用ライト")}</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-4 text-[10px] font-black uppercase text-gray-400 mt-1">
                    <span>
                      {L("Region:", "リージョン:")}{" "}
                      <strong className="text-white">
                        {selectedRegion === "ALL" ? t("common.allRegions") : selectedRegion}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      {L("Mode:", "モード:")} <strong className="text-white">{gameMode === "set" ? t("common.setMode") : t("common.gameMode")}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      {L("Team Games:", "チーム試合数:")} <strong className="text-primary">{teamTotalGames}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      {L("Map Games:", "マップ試合数:")} <strong className="text-primary">{mapTotalMatches}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* MAIN BODY: DATA PANELS & BANS / NOTES COLUMN */}
          <div
            className="grid gap-2.5 pt-3 flex-1 items-stretch"
            style={{
              gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1.15fr) minmax(0, 2.2fr) 225px",
            }}
          >
            {/* COLUMN 1: TEAM MOST PICKED */}
            <div className="rounded-xl border border-white/10 bg-[#0c1017]/70 p-2.5 flex flex-col min-w-0">
              <div className="pb-1.5 mb-1.5 border-b border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-black text-white uppercase tracking-tight truncate">
                    {L("Team Most Picked", "チーム上位ピック")}
                  </h3>
                  <p className="text-[9px] text-gray-400 truncate">
                    {L(
                      `${selectedTeam?.name || "Team"} on ${selectedMap?.name || "Map"}`,
                      `${selectedTeam?.name || "チーム"} / ${selectedMap?.name || "全マップ"}`
                    )}
                  </p>
                </div>
                <span className="text-[10px] font-black text-primary font-mono">
                  {teamPicks.length}
                </span>
              </div>
              <div className="flex-1 overflow-hidden">
                <RankedStatsTable
                  data={teamPicks.slice(0, 15)}
                  isLoading={isLoadingStats}
                  totalGamesForPickRate={teamTotalGames}
                  gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                  itemsPerPage={15}
                  hidePagination={true}
                  hidePickRate={true}
                  emptyLabel={L("No picks recorded", "ピック記録がありません")}
                />
              </div>
            </div>

            {/* COLUMN 2: TEAM PAIRS O TEAM BANS (OPPONENT BANS) */}
            {secondaryView === "pairs" ? (
              <div className="rounded-xl border border-white/10 bg-[#0c1017]/70 p-2.5 flex flex-col min-w-0">
                <div className="pb-1.5 mb-1.5 border-b border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-black text-white uppercase tracking-tight truncate">
                      {L("Team Pairs", "チーム主力デュオ")}
                    </h3>
                    <p className="text-[9px] text-gray-400 truncate">
                      {L(`Duos played by ${selectedTeam?.name || "Team"}`, `${selectedTeam?.name || "チーム"} の使用デュオ`)}
                    </p>
                  </div>
                  <span className="text-[10px] font-black text-primary font-mono">
                    {teamPairs.length}
                  </span>
                </div>
                <div className="flex-1 overflow-hidden">
                  <RankedStatsTable
                    data={teamPairs.slice(0, 15)}
                    isLoading={isLoadingStats}
                    isPairs={true}
                    gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                    itemsPerPage={15}
                    hidePagination={true}
                    emptyLabel={L("No pairs recorded", "デュオ記録がありません")}
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-red-500/20 bg-gray-900/60 p-2.5 flex flex-col min-w-0">
                <div className="pb-1.5 mb-1.5 border-b border-red-500/20 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-black text-red-400 uppercase tracking-tight truncate">
                      {L("Opponent Bans", "相手チームのBAN")}
                    </h3>
                    <p className="text-[9px] text-gray-400 truncate">
                      {L(
                        `Bans vs ${selectedTeam?.name || "Team"} (${totalMatchesWithBans} sets)`,
                        `対 ${selectedTeam?.name || "チーム"} BAN（${totalMatchesWithBans} セット）`
                      )}
                    </p>
                  </div>
                  <span className="text-[10px] font-black text-red-400 font-mono">
                    {teamBans.length}
                  </span>
                </div>
                <div className="flex-1 overflow-hidden">
                  <RankedStatsTable
                    data={teamBans.slice(0, 15)}
                    isLoading={isLoadingStats}
                    isBans={true}
                    itemsPerPage={15}
                    hidePagination={true}
                    emptyLabel={L("No bans recorded", "BAN記録がありません")}
                  />
                </div>
              </div>
            )}

            {/* COLUMN 3: MAP META UNIFICADO (1-30 CON UN SOLO CONTENEDOR Y ENCABEZADO) */}
            <div className="rounded-xl border border-white/10 bg-[#0c1017]/70 p-2.5 flex flex-col min-w-0">
              <div className="pb-1.5 mb-1.5 border-b border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-black text-white uppercase tracking-tight truncate">
                    {L("Map Meta", "マップメタ")}
                  </h3>
                  <p className="text-[9px] text-gray-400 truncate">
                    {L(
                      `Top 30 picks on ${selectedMap?.name || "Map"} (${selectedRegion === "ALL" ? "All Regions" : selectedRegion})`,
                      `${selectedMap?.name || "マップ"}（${selectedRegion === "ALL" ? "全リージョン" : selectedRegion}）上位30ピック`
                    )}
                  </p>
                </div>
                <span className="text-[10px] font-black text-primary font-mono">1 - 30</span>
              </div>
              <div className="flex-1 grid grid-cols-2 gap-3 overflow-hidden">
                <RankedStatsTable
                  data={mapPicksCol1}
                  isLoading={isLoadingStats}
                  totalGamesForPickRate={mapTotalMatches}
                  gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                  itemsPerPage={15}
                  startIndexOffset={0}
                  hidePagination={true}
                  hidePickRate={true}
                  emptyLabel={L("No map data", "マップデータがありません")}
                />
                <RankedStatsTable
                  data={mapPicksCol2}
                  isLoading={isLoadingStats}
                  totalGamesForPickRate={mapTotalMatches}
                  gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                  itemsPerPage={15}
                  startIndexOffset={15}
                  hidePagination={true}
                  hidePickRate={true}
                  emptyLabel={L("No extended data", "追加データがありません")}
                />
              </div>
            </div>

            {/* COLUMN 4 / 5: FP BANS + LP BANS + NOTES BOX */}
            <div className="flex flex-col gap-3 min-w-0 justify-between">
              {/* FP BANS */}
              <div
                className={`rounded-xl border p-2.5 flex flex-col transition-colors ${
                  printableWhiteTheme
                    ? "border-blue-300 bg-white shadow-sm"
                    : "border-blue-500/30 bg-blue-950/20"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`text-[11px] font-black tracking-widest uppercase flex items-center gap-1.5 ${
                      printableWhiteTheme ? "text-blue-700" : "text-blue-400"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        printableWhiteTheme ? "bg-blue-600" : "bg-blue-500 animate-pulse"
                      }`}
                    />
                    {L("FP BANS", "先攻 BAN")}
                  </span>
                  <span
                    className={`text-[9px] ${
                      printableWhiteTheme ? "text-gray-600 font-bold" : "text-gray-400"
                    }`}
                  >
                    {L("First Pick", "先攻 (FP)")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {fpBans.map((banId, idx) => {
                    const brawler = getBrawler(banId);
                    return (
                      <button
                        key={idx}
                        onClick={() =>
                          handleOpenBanModal("fp", idx, L(`Select FP Ban #${idx + 1}`, `先攻BAN #${idx + 1} を選択`))
                        }
                        className={`relative aspect-square rounded-lg border-2 transition-all flex items-center justify-center overflow-hidden group ${
                          brawler
                            ? printableWhiteTheme
                              ? "border-blue-600 bg-blue-50 shadow-sm"
                              : "border-blue-500 bg-blue-950/60 shadow-sm"
                            : printableWhiteTheme
                            ? "border-dashed border-gray-300 bg-gray-50 hover:border-blue-500"
                            : "border-dashed border-gray-700 bg-gray-900/60 hover:border-blue-400"
                        }`}
                        title={brawler ? brawler.name : L("Select FP Ban", "先攻BANを選択")}
                      >
                        {brawler ? (
                          <>
                            <img
                              src={`/brawlers/${brawler.id}.png`}
                              alt={brawler.name}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/brawlers/default.png";
                              }}
                            />
                            <div className="absolute top-1/2 left-0 right-0 h-[2px] bg-red-500 -rotate-45 pointer-events-none opacity-80" />
                          </>
                        ) : (
                          <span
                            className={`text-[10px] font-black ${
                              printableWhiteTheme ? "text-gray-400" : "text-gray-600"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LP BANS */}
              <div
                className={`rounded-xl border p-2.5 flex flex-col transition-colors ${
                  printableWhiteTheme
                    ? "border-red-300 bg-white shadow-sm"
                    : "border-red-500/30 bg-red-950/20"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`text-[11px] font-black tracking-widest uppercase flex items-center gap-1.5 ${
                      printableWhiteTheme ? "text-red-700" : "text-red-400"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        printableWhiteTheme ? "bg-red-600" : "bg-red-500 animate-pulse"
                      }`}
                    />
                    {L("LP BANS", "後攻 BAN")}
                  </span>
                  <span
                    className={`text-[9px] ${
                      printableWhiteTheme ? "text-gray-600 font-bold" : "text-gray-400"
                    }`}
                  >
                    {L("Last Pick", "後攻 (LP)")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {lpBans.map((banId, idx) => {
                    const brawler = getBrawler(banId);
                    return (
                      <button
                        key={idx}
                        onClick={() =>
                          handleOpenBanModal("lp", idx, L(`Select LP Ban #${idx + 1}`, `後攻BAN #${idx + 1} を選択`))
                        }
                        className={`relative aspect-square rounded-lg border-2 transition-all flex items-center justify-center overflow-hidden group ${
                          brawler
                            ? printableWhiteTheme
                              ? "border-red-600 bg-red-50 shadow-sm"
                              : "border-red-500 bg-red-950/60 shadow-sm"
                            : printableWhiteTheme
                            ? "border-dashed border-gray-300 bg-gray-50 hover:border-red-500"
                            : "border-dashed border-gray-700 bg-gray-900/60 hover:border-red-400"
                        }`}
                        title={brawler ? brawler.name : L("Select LP Ban", "後攻BANを選択")}
                      >
                        {brawler ? (
                          <>
                            <img
                              src={`/brawlers/${brawler.id}.png`}
                              alt={brawler.name}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/brawlers/default.png";
                              }}
                            />
                            <div className="absolute top-1/2 left-0 right-0 h-[2px] bg-red-500 -rotate-45 pointer-events-none opacity-80" />
                          </>
                        ) : (
                          <span
                            className={`text-[10px] font-black ${
                              printableWhiteTheme ? "text-gray-400" : "text-gray-600"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* NOTES BOX */}
              <div
                className={`rounded-xl border p-2.5 flex-1 flex flex-col transition-colors ${
                  printableWhiteTheme
                    ? "border-gray-300 bg-white shadow-sm"
                    : "border-gray-800 bg-gray-900/80"
                }`}
              >
                <div
                  className={`flex items-center justify-between mb-1 pb-1 border-b ${
                    printableWhiteTheme ? "border-gray-200" : "border-gray-800"
                  }`}
                >
                  <span
                    className={`text-[10px] font-black tracking-widest uppercase flex items-center gap-1 ${
                      printableWhiteTheme ? "text-gray-900" : "text-primary"
                    }`}
                  >
                    <Edit3 className="w-3 h-3" />
                    {L("NOTES", "メモ")}
                  </span>
                  <span
                    className={`text-[9px] font-mono ${
                      printableWhiteTheme ? "text-gray-500 font-bold" : "text-gray-500"
                    }`}
                  >
                    {L("Stage Strategy", "ステージ戦略")}
                  </span>
                </div>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={L(
                    "Stage notes, counters, draft order, lane priorities...",
                    "試合メモ、カウンター、ドラフト順、レーン優先度など..."
                  )}
                  className={`w-full flex-1 rounded-lg p-2 text-xs resize-none font-sans leading-relaxed focus:outline-none transition-colors ${
                    printableWhiteTheme
                      ? "bg-gray-50/80 border border-gray-200 text-gray-900 placeholder:text-gray-400 focus:border-gray-400"
                      : "bg-black/40 border border-gray-800/80 text-gray-200 placeholder:text-gray-600 focus:border-primary/50"
                  }`}
                />
              </div>
            </div>
          </div>

          {/* FOOTER BAR: PRINT STRATS */}
          <div className="flex items-center justify-between pt-3 mt-3 border-t border-gray-800/80 text-[10px] text-gray-500 font-mono">
            <div>{L("Print Strats", "戦略シート印刷")}</div>
            <div>{L("A4 Landscape", "A4 横向き")}</div>
          </div>
        </div>
      </div>

      {/* Brawler Selection Modal for Bans */}
      <BrawlerSelectModal
        isOpen={activeBanSlot !== null}
        onClose={() => setActiveBanSlot(null)}
        title={activeBanSlot?.title || t("common.selectBrawler")}
        allBrawlers={allBrawlers}
        disabledBrawlerIds={allSelectedBanIds}
        currentSelectedId={
          activeBanSlot
            ? activeBanSlot.type === "global"
              ? globalBans[activeBanSlot.index]
              : activeBanSlot.type === "fp"
              ? fpBans[activeBanSlot.index]
              : lpBans[activeBanSlot.index]
            : null
        }
        onSelect={handleSelectBanBrawler}
      />
    </div>
  );
}
