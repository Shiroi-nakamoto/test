"use client";

import { useState, useEffect, useCallback, useMemo, ReactNode } from "react";
import {
  Users,
  Trophy,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X as CloseIcon,
  Activity,
  ZoomIn,
  Shield,
  Swords,
  Layers,
  TrendingUp,
  TrendingDown,
  Gamepad2,
} from "lucide-react";

import {
  calculateTeamStats,
  getAvailableMaps,
  BrawlerStats,
} from "@/lib/analytics/calculations";
import {
  getTeamBrawlerPairs,
  getTeamDeepDiveBans,
  getTeamGames,
  PairStat,
  TeamGameRow,
} from "@/lib/analytics/teamDeepDive";
import TeamSelector from "@/components/analytics/TeamSelector";
import MapSelector from "@/components/analytics/MapSelector";
import RankedStatsTable from "@/components/analytics/RankedStatsTable";
import FullSetsTable from "@/components/analytics/FullSetsTable";
import TimeRangeControl, {
  TimeRangeValue,
} from "@/components/analytics/TimeRangeControl";
import ZoomModal from "@/components/analytics/ZoomModal";
import { getAllTeams, getTeamsByRegion, Team, REGIONS } from "@/lib/teams";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";
import type { Map as MapType, MapStats, MatchupStats } from "@/types/brawlers";
import { useTranslation } from "@/lib/i18n";

type MapSortBy = "games" | "mode" | "impact";

interface CompetitiveModeItem {
  key: string;
  label: string;
  iconUrl: string;
  games: number;
  wins: number;
  winRate: number;
}

interface ModeMapGroup {
  mode: CompetitiveModeItem;
  maps: MapStats[];
}

const COMPETITIVE_MODES = [
  {
    key: "brawlball",
    label: "Brawl Ball",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000005.png",
    compMaps: ["Pinball Dreams", "Backyard Bowl", "Pinhole Punt"],
  },
  {
    key: "gemgrab",
    label: "Gem Grab",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000000.png",
    compMaps: ["Gem Fort", "Hard Rock Mine", "Deathcap Trap"],
  },
  {
    key: "heist",
    label: "Heist",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000002.png",
    compMaps: ["Kaboom Canyon", "Bridge Too Far", "Hot Potato"],
  },
  {
    key: "hotzone",
    label: "Hot Zone",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000017.png",
    compMaps: ["Ring of Fire", "Open Business", "Parallel Plays"],
  },
  {
    key: "knockout",
    label: "Knockout",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000020.png",
    compMaps: ["New Horizons", "Goldarm Gulch", "Belle's Rock"],
  },
  {
    key: "bounty",
    label: "Bounty",
    iconUrl: "https://cdn.brawlify.com/game-modes/regular/48000003.png",
    compMaps: [] as string[],
  },
];

function normalizeModeKey(mode?: string): string {
  return String(mode || "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

function getWinRateColor(rate: number) {
  if (rate >= 60) return "text-green-400";
  if (rate >= 50) return "text-yellow-400";
  if (rate >= 40) return "text-orange-400";
  return "text-red-400";
}

const DEFAULT_TIME_RANGE: TimeRangeValue = {
  mode: "days",
  days: "30",
  startDate: "",
  endDate: "",
};

function daysFromRange(range: TimeRangeValue): number | undefined {
  if (range.mode !== "days") return undefined;
  const n = parseInt(range.days, 10);
  return n > 0 ? n : undefined;
}

/* ============================================================
   PANEL REUTILIZABLE
   ============================================================ */
function Panel({
  icon,
  title,
  subtitle,
  onZoom,
  children,
  heightFull = false,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onZoom?: () => void;
  children: ReactNode;
  heightFull?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl flex flex-col shadow-xl ${
        heightFull ? "h-full" : ""
      }`}
    >
      <div className="h-[52px] min-h-[52px] px-4 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <div className="min-w-0">
            <h3 className="font-semibold text-white text-sm leading-tight truncate">
              {title}
            </h3>
            <p className="text-[10px] text-gray-500 leading-tight truncate">
              {subtitle}
            </p>
          </div>
        </div>
        {onZoom && (
          <button
            onClick={onZoom}
            className="p-1.5 hover:bg-gray-700/50 rounded-lg flex-shrink-0"
          >
            <ZoomIn className="w-4 h-4 text-gray-400" />
          </button>
        )}
      </div>
      <div className={`p-3 ${heightFull ? "flex-1 min-h-0 flex flex-col" : ""}`}>
        {children}
      </div>
    </div>
  );
}

/* ============================================================
   LISTA DE MAPAS (Imagen + Mapa + Picks + Winrate)
   ============================================================ */
function MapRankedList({
  data,
  availableMaps,
  gamesLabel,
  isLoading,
  fixedRows = 9,
  ranks,
  emptyLabel = "No maps recorded",
}: {
  data: MapStats[];
  availableMaps: MapType[];
  gamesLabel: string;
  isLoading: boolean;
  fixedRows?: number;
  ranks?: number[];
  emptyLabel?: string;
}) {
  const getMapImageUrl = (mapName: string) => {
    const mapObj = availableMaps.find(
      (m) => m.name.toLowerCase() === mapName.toLowerCase()
    );
    if (mapObj) {
      return mapObj.imageUrl || `/maps/${mapObj.id}.png`;
    }
    return "/maps/all.png";
  };

  const gridStyle = {
    display: "grid",
    gridTemplateColumns: "26px 1fr 64px 68px",
    columnGap: "10px",
  };

  if (isLoading) {
    return (
      <div className="space-y-2.5 py-1">
        {[...Array(fixedRows || 9)].map((_, i) => (
          <div
            key={i}
            className="h-12 bg-gray-800/40 rounded-lg animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col h-full flex-1 justify-between">
      {/* Cabecera */}
      <div
        style={gridStyle}
        className="items-center px-2 pb-2.5 border-b border-gray-700/50 text-[10px] font-black text-gray-500 uppercase tracking-widest"
      >
        <span className="text-right pr-1">#</span>
        <span>Map</span>
        <span className="text-center">{gamesLabel}</span>
        <span className="text-right pr-1">WR</span>
      </div>

      {/* Filas */}
      <div className="flex-1 flex flex-col justify-around py-1 divide-y divide-gray-800/30">
        {data.length > 0 ? (
          <>
            {data.map((item, idx) => (
              <div
                key={`${item.mapName}-${idx}`}
                style={gridStyle}
                className="items-center px-2 py-2 hover:bg-white/5 transition-colors rounded-lg border border-transparent hover:border-white/10"
              >
                <span className="text-gray-500 font-black pr-1 opacity-50 text-right text-[10px] tabular-nums">
                  {ranks ? ranks[idx] : idx + 1}
                </span>

                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 border border-white/10 overflow-hidden flex-shrink-0">
                    <img
                      src={getMapImageUrl(item.mapName)}
                      alt={item.mapName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/maps/all.png";
                      }}
                    />
                  </div>
                  <span className="truncate text-xs font-bold text-white uppercase tracking-tight">
                    {item.mapName}
                  </span>
                </div>

                <span className="text-center text-xs text-gray-200 font-bold tabular-nums">
                  {item.games.toLocaleString()}
                </span>

                <span
                  className={`text-right pr-1 text-xs font-black tabular-nums ${getWinRateColor(
                    item.winRate
                  )}`}
                >
                  {item.winRate.toFixed(1)}%
                </span>
              </div>
            ))}

            {fixedRows > 0 &&
              fixedRows > data.length &&
              [...Array(fixedRows - data.length)].map((_, i) => (
                <div
                  key={`empty-map-${i}`}
                  style={gridStyle}
                  className="items-center px-2 py-2 opacity-10 pointer-events-none"
                >
                  <span className="text-right pr-1 text-gray-600 font-mono text-[11px]">
                    {data.length + i + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gray-800 border border-gray-700/50" />
                    <span className="text-gray-600 text-xs">---</span>
                  </div>
                  <span className="text-center text-gray-700 font-mono text-xs">
                    -
                  </span>
                  <span className="text-right pr-1 text-gray-700 font-mono text-xs">
                    -
                  </span>
                </div>
              ))}
          </>
        ) : (
          <div className="p-10 text-center text-gray-500 text-xs">
            {emptyLabel}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   LISTA DE MAPAS AGRUPADOS POR MODO (3 modos x 3 mapas Comp)
   ============================================================ */
function ModeGroupedMapsList({
  groups,
  availableMaps,
  gamesLabel,
  isLoading,
}: {
  groups: ModeMapGroup[];
  availableMaps: MapType[];
  gamesLabel: string;
  isLoading: boolean;
}) {
  const getMapImageUrl = (mapName: string) => {
    const mapObj = availableMaps.find(
      (m) => m.name.toLowerCase() === mapName.toLowerCase()
    );
    if (mapObj) {
      return mapObj.imageUrl || `/maps/${mapObj.id}.png`;
    }
    return "/maps/all.png";
  };

  const gridStyle = {
    display: "grid",
    gridTemplateColumns: "22px 1fr 56px 62px",
    columnGap: "8px",
  };

  if (isLoading) {
    return (
      <div className="space-y-3 py-1 flex-1 flex flex-col justify-between">
        {[...Array(3)].map((_, i) => (
          <div
            key={i}
            className="h-36 bg-gray-800/40 rounded-xl animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col h-full flex-1 justify-between gap-2.5">
      {groups.map((group) => (
        <div
          key={group.mode.key}
          className="rounded-xl border border-white/10 bg-black/30 p-2 flex flex-col flex-1 justify-between"
        >
          {/* Cabecera del Modo */}
          <div className="flex items-center justify-between px-1.5 pb-1.5 mb-1 border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={group.mode.iconUrl}
                alt={group.mode.label}
                className="w-4 h-4 object-contain flex-shrink-0"
              />
              <span className="text-[11px] font-black text-white uppercase tracking-wider truncate">
                {group.mode.label}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] font-black tabular-nums flex-shrink-0">
              <span className="text-gray-400">
                {group.mode.games.toLocaleString()} {gamesLabel}
              </span>
            </div>
          </div>

          {/* 3 mapas Comp ordenados del más jugado al menos jugado (1-3) */}
          <div className="flex-1 flex flex-col justify-around divide-y divide-gray-800/30">
            {group.maps.map((item, idx) => (
              <div
                key={item.mapName}
                style={gridStyle}
                className="items-center px-1.5 py-1.5 hover:bg-white/5 transition-colors rounded-lg"
              >
                <span className="text-gray-500 font-black pr-0.5 opacity-50 text-right text-[10px] tabular-nums">
                  {idx + 1}
                </span>

                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-md bg-primary/10 border border-white/10 overflow-hidden flex-shrink-0">
                    <img
                      src={getMapImageUrl(item.mapName)}
                      alt={item.mapName}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/maps/all.png";
                      }}
                    />
                  </div>
                  <span className="truncate text-xs font-bold text-white uppercase tracking-tight">
                    {item.mapName}
                  </span>
                </div>

                <span className="text-center text-xs text-gray-200 font-bold tabular-nums">
                  {item.games.toLocaleString()}
                </span>

                <span
                  className={`text-right pr-0.5 text-xs font-black tabular-nums ${
                    item.games > 0
                      ? getWinRateColor(item.winRate)
                      : "text-gray-600"
                  }`}
                >
                  {item.games > 0 ? `${item.winRate.toFixed(1)}%` : "—"}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ============================================================
   LISTA DE GAMEMODES (6 modos competitivos con icono, games/sets y WR)
   ============================================================ */
function GamemodesRankedList({
  data,
  gamesLabel,
  isLoading,
}: {
  data: CompetitiveModeItem[];
  gamesLabel: string;
  isLoading: boolean;
}) {
  const gridStyle = {
    display: "grid",
    gridTemplateColumns: "22px 1fr 52px 58px",
    columnGap: "8px",
  };

  if (isLoading) {
    return (
      <div className="space-y-3 py-1 flex-1 flex flex-col justify-around">
        {[...Array(6)].map((_, i) => (
          <div
            key={i}
            className="h-14 bg-gray-800/40 rounded-lg animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col h-full flex-1 justify-between">
      {/* Cabecera */}
      <div
        style={gridStyle}
        className="items-center px-2 pb-2.5 border-b border-gray-700/50 text-[10px] font-black text-gray-500 uppercase tracking-widest"
      >
        <span className="text-right pr-1">#</span>
        <span>Mode</span>
        <span className="text-center">{gamesLabel}</span>
        <span className="text-right pr-1">WR</span>
      </div>

      {/* Filas (6 modos distribuidos equitativamente en toda la altura del panel) */}
      <div className="flex-1 flex flex-col">
        {data.map((item, idx) => (
          <div
            key={item.key}
            className="flex-1 flex items-center border-b border-gray-800/30 last:border-b-0"
          >
            <div
              style={gridStyle}
              className="w-full items-center px-2 py-2 hover:bg-white/5 transition-colors rounded-lg border border-transparent hover:border-white/10"
            >
              <span className="text-gray-500 font-black pr-1 opacity-50 text-right text-[10px] tabular-nums">
                {idx + 1}
              </span>

              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-black/40 border border-white/10 p-1.5 flex items-center justify-center flex-shrink-0">
                  <img
                    src={item.iconUrl}
                    alt={item.label}
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="truncate text-xs font-bold text-white uppercase tracking-tight">
                  {item.label}
                </span>
              </div>

              <span className="text-center text-xs text-gray-200 font-bold tabular-nums">
                {item.games.toLocaleString()}
              </span>

              <span
                className={`text-right pr-1 text-xs font-black tabular-nums ${
                  item.games > 0 ? getWinRateColor(item.winRate) : "text-gray-600"
                }`}
              >
                {item.games > 0 ? `${item.winRate.toFixed(1)}%` : "—"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   PAGE (ESTADO UNIFICADO PARA GENERAL DATA Y MAPS DATA)
   ============================================================ */
export default function TeamsPage() {
  const { t } = useTranslation();
  const { hiddenMaps, isInitialized: isFiltersInitialized } = useAnalyticsFilters();
  const [viewMode, setViewMode] = useState<"general" | "maps">("general");
  const [secondaryView, setSecondaryView] = useState<"pairs" | "bans">("pairs");
  const [mapSortBy, setMapSortBy] = useState<MapSortBy>("games");

  // Filtros compartidos entre General Data y Maps Data
  const [teams, setTeams] = useState<Team[]>([]);
  const [regionFilter, setRegionFilter] = useState<string>("ALL");
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);

  const [maps, setMaps] = useState<MapType[]>([]);
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null);

  const [timeRange, setTimeRange] = useState<TimeRangeValue>(DEFAULT_TIME_RANGE);
  const [gameMode, setGameMode] = useState<"game" | "set">("game");

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMapMaximized, setIsMapMaximized] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  // Datos de General Data
  const [isLoading, setIsLoading] = useState(false);
  const [brawlerStats, setBrawlerStats] = useState<BrawlerStats | null>(null);
  const [pairs, setPairs] = useState<PairStat[]>([]);
  const [bans, setBans] = useState<MatchupStats[]>([]);
  const [pairsLoading, setPairsLoading] = useState(false);
  const [sets, setSets] = useState<TeamGameRow[]>([]);
  const [setsLoading, setSetsLoading] = useState(false);

  // Datos de Maps Data (all maps del equipo con el mismo team/date/gameMode)
  const [mapsDataStats, setMapsDataStats] = useState<MapStats[]>([]);
  const [mapsDataLoading, setMapsDataLoading] = useState(false);

  const [zoomPanel, setZoomPanel] = useState<string | null>(null);

  // Carga inicial con persistencia (auto-reset tras inactividad)
  useEffect(() => {
    if (!isFiltersInitialized) return;
    async function init() {
      setIsInitializing(true);
      const allTeams = getAllTeams();
      const availableMaps = await getAvailableMaps();
      setTeams(allTeams);
      setMaps(availableMaps);
      const firstVisibleMap =
        availableMaps.find((m) => !hiddenMaps.includes(m.id.toString())) ||
        availableMaps[0] ||
        null;

      const saved = loadDashboardState<{
        teamName: string | null;
        mapId: number | "all" | null;
        timeRange: TimeRangeValue;
        gameMode: "game" | "set";
        regionFilter: string;
        secondaryView: "pairs" | "bans";
        viewMode: "general" | "maps";
        mapSortBy: MapSortBy;
      }>("teams");

      if (saved) {
        if (saved.regionFilter) setRegionFilter(saved.regionFilter);
        if (saved.teamName) {
          const team = allTeams.find((t) => t.name === saved.teamName);
          if (team) setSelectedTeam(team);
          else if (allTeams.length > 0) setSelectedTeam(allTeams[0]);
        } else if (allTeams.length > 0) {
          setSelectedTeam(allTeams[0]);
        }

        if (saved.mapId === "all" || saved.mapId === null) {
          setSelectedMap(null);
        } else if (saved.mapId) {
          const map = availableMaps.find((m) => m.id === saved.mapId);
          setSelectedMap(map || firstVisibleMap);
        } else {
          setSelectedMap(firstVisibleMap);
        }

        if (saved.timeRange) setTimeRange(saved.timeRange);
        if (saved.gameMode === "game" || saved.gameMode === "set") setGameMode(saved.gameMode);
        if (saved.secondaryView === "pairs" || saved.secondaryView === "bans") setSecondaryView(saved.secondaryView);
        if (saved.viewMode === "general" || saved.viewMode === "maps") setViewMode(saved.viewMode);
        if (saved.mapSortBy === "games" || saved.mapSortBy === "mode" || saved.mapSortBy === "impact") {
          setMapSortBy(saved.mapSortBy);
        }
      } else {
        if (allTeams.length > 0) setSelectedTeam(allTeams[0]);
        setSelectedMap(firstVisibleMap);
      }

      setIsInitializing(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFiltersInitialized]);

  // Persistencia centralizada con TTL de inactividad
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("teams", {
      teamName: selectedTeam?.name ?? null,
      mapId: selectedMap ? selectedMap.id : "all",
      timeRange,
      gameMode,
      regionFilter,
      secondaryView,
      viewMode,
      mapSortBy,
    });
  }, [
    isInitializing,
    selectedTeam,
    selectedMap,
    timeRange,
    gameMode,
    regionFilter,
    secondaryView,
    viewMode,
    mapSortBy,
  ]);

  const handleSecondaryViewChange = (mode: "pairs" | "bans") => {
    setSecondaryView(mode);
  };

  // Si cambia la región y el equipo actual no pertenece a ella, elegir otro
  const teamsInRegion = getTeamsByRegion(teams, regionFilter);
  useEffect(() => {
    if (
      selectedTeam &&
      regionFilter !== "ALL" &&
      !teamsInRegion.some((t) => t.name === selectedTeam.name)
    ) {
      setSelectedTeam(teamsInRegion[0] || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionFilter]);

  // Fetch General Data
  const runGeneralAnalysis = useCallback(async () => {
    if (!selectedTeam) return;

    const commonParams = {
      playerTags: selectedTeam.players
        .map((p) => p.TAG)
        .filter((t) => t && t.trim() !== ""),
      mapName: selectedMap?.name || "all",
      days: daysFromRange(timeRange),
      startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
      endDate:
        timeRange.mode === "custom"
          ? timeRange.endDate || undefined
          : undefined,
      region: "ALL",
      decisiveOnly: gameMode === "set",
    };

    setIsLoading(true);
    setPairsLoading(true);
    setSetsLoading(true);

    try {
      const [teamStats, pairStats, banStats, games] = await Promise.all([
        calculateTeamStats({
          ...commonParams,
          teamName: selectedTeam.name,
        }),
        getTeamBrawlerPairs(commonParams),
        getTeamDeepDiveBans(commonParams),
        getTeamGames({ ...commonParams, decisiveOnly: true }),
      ]);

      setBrawlerStats(teamStats);
      setPairs(pairStats);
      setBans(banStats);
      setSets(games);
    } catch (error) {
      console.error("Team analysis error:", error);
      setBrawlerStats(null);
      setPairs([]);
      setBans([]);
      setSets([]);
    } finally {
      setIsLoading(false);
      setPairsLoading(false);
      setSetsLoading(false);
    }
  }, [selectedTeam, selectedMap, timeRange, gameMode]);

  // Fetch Maps Data (mismo equipo, fechas y modo GAME/SET)
  const runMapsAnalysis = useCallback(async () => {
    if (!selectedTeam) return;

    setMapsDataLoading(true);
    try {
      const result = await calculateTeamStats({
        playerTags: selectedTeam.players
          .map((p) => p.TAG)
          .filter((t) => t && t.trim() !== ""),
        teamName: selectedTeam.name,
        mapName: "all",
        region: "ALL",
        days: daysFromRange(timeRange),
        startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
        endDate:
          timeRange.mode === "custom"
            ? timeRange.endDate || undefined
            : undefined,
        decisiveOnly: gameMode === "set",
      });
      setMapsDataStats(result?.mapStats || []);
    } catch (error) {
      console.error("Maps data error:", error);
      setMapsDataStats([]);
    } finally {
      setMapsDataLoading(false);
    }
  }, [selectedTeam, timeRange, gameMode]);

  useEffect(() => {
    if (!isInitializing && selectedTeam && viewMode === "general") {
      runGeneralAnalysis();
    }
  }, [isInitializing, selectedTeam, viewMode, runGeneralAnalysis]);

  useEffect(() => {
    if (!isInitializing && selectedTeam && viewMode === "maps") {
      runMapsAnalysis();
    }
  }, [isInitializing, selectedTeam, viewMode, runMapsAnalysis]);

  // Ordenación para Maps Data -> Top 9 / Bottom 9, Gamemodes y agrupación por Modo (Comp)
  const {
    sortedMapsDesc,
    mostPlayedMaps,
    leastPlayedMaps,
    leastPlayedRanks,
    gamemodeStats,
    top3ModeGroups,
    bottom3ModeGroups,
  } = useMemo(() => {
    const scoreOf = (games: number, winRate: number) => {
      if (mapSortBy === "impact") return winRate * Math.pow(games, 0.7);
      return games;
    };

    const sortedDesc = [...mapsDataStats].sort((a, b) => {
      const diff = scoreOf(b.games, b.winRate) - scoreOf(a.games, a.winRate);
      if (diff !== 0) return diff;
      if (b.games !== a.games) return b.games - a.games;
      return b.winRate - a.winRate;
    });

    const top9 = sortedDesc.slice(0, 9);
    const remaining = sortedDesc.slice(9);
    // Los 9 menores (o los que queden) ordenados de menor a mayor, conservando su posición global (ej. 18, 17, ..., 10)
    const bottom9 = remaining.slice(-9).reverse();
    const bottom9Ranks = bottom9.map((_, idx) => sortedDesc.length - idx);

    // Lookup rápido de stats por nombre de mapa
    const statsByMapName = new Map<string, MapStats>();
    for (const ms of mapsDataStats) {
      if (ms.mapName) {
        statsByMapName.set(ms.mapName.toLowerCase(), ms);
      }
    }

    // Agregación de los 6 gamemodes competitivos a partir de mapsDataStats
    const mapModeLookup = new Map<string, string>();
    for (const m of maps) {
      mapModeLookup.set(m.name.toLowerCase(), normalizeModeKey(m.mode));
    }

    const modeAcc = new Map<string, { games: number; wins: number }>();
    for (const cm of COMPETITIVE_MODES) {
      modeAcc.set(cm.key, { games: 0, wins: 0 });
    }

    for (const ms of mapsDataStats) {
      const directKey = normalizeModeKey(ms.mode);
      const modeKey = modeAcc.has(directKey)
        ? directKey
        : mapModeLookup.get((ms.mapName || "").toLowerCase()) || "";
      if (!modeAcc.has(modeKey)) continue;
      const entry = modeAcc.get(modeKey)!;
      entry.games += ms.games || 0;
      const itemWins =
        typeof ms.wins === "number"
          ? ms.wins
          : ((ms.winRate || 0) / 100) * (ms.games || 0);
      entry.wins += itemWins;
    }

    const modesList: CompetitiveModeItem[] = COMPETITIVE_MODES.map((cm) => {
      const acc = modeAcc.get(cm.key)!;
      const wr = acc.games > 0 ? (acc.wins / acc.games) * 100 : 0;
      return {
        key: cm.key,
        label: cm.label,
        iconUrl: cm.iconUrl,
        games: acc.games,
        wins: Math.round(acc.wins),
        winRate: wr,
      };
    }).sort((a, b) => {
      const diff = scoreOf(b.games, b.winRate) - scoreOf(a.games, a.winRate);
      if (diff !== 0) return diff;
      return b.games - a.games;
    });

    // Agrupación por modo (solo modos con mapas Comp, ordenados de más jugado a menos jugado): 3 mapas Comp por modo (1-3)
    const modesByPlayed = [...modesList]
      .filter((m) => {
        const cfg = COMPETITIVE_MODES.find((c) => c.key === m.key);
        return cfg && cfg.compMaps.length > 0;
      })
      .sort((a, b) => {
        if (b.games !== a.games) return b.games - a.games;
        return b.winRate - a.winRate;
      });

    const allModeGroups: ModeMapGroup[] = modesByPlayed.map((modeItem) => {
      const cfg = COMPETITIVE_MODES.find((c) => c.key === modeItem.key)!;
      const compMapStats: MapStats[] = cfg.compMaps
        .map((mapName) => {
          const existing = statsByMapName.get(mapName.toLowerCase());
          if (existing) return existing;
          return {
            mapName,
            mode: modeItem.label,
            games: 0,
            winRate: 0,
            pickRate: 0,
            wins: 0,
            losses: 0,
            draws: 0,
            performance: "",
          };
        })
        .sort((a, b) => {
          if (b.games !== a.games) return b.games - a.games;
          return b.winRate - a.winRate;
        });

      return {
        mode: modeItem,
        maps: compMapStats,
      };
    });

    return {
      sortedMapsDesc: sortedDesc,
      mostPlayedMaps: top9,
      leastPlayedMaps: bottom9,
      leastPlayedRanks: bottom9Ranks,
      gamemodeStats: modesList,
      top3ModeGroups: allModeGroups.slice(0, 3),
      bottom3ModeGroups: allModeGroups.slice(3),
    };
  }, [mapsDataStats, mapSortBy, maps]);

  const withTop30 = (brawlerStats?.with || []).slice(0, 30);
  const againstTop30 = (brawlerStats?.against || []).slice(0, 30);

  const pairsAsMatchup = pairs.map((p) => ({
    brawlerId: p.key,
    brawlerName: `${p.brawlerNames[0]} + ${p.brawlerNames[1]}`,
    brawlerIds: p.brawlerIds,
    brawlerNames: p.brawlerNames,
    games: p.games,
    wins: p.wins,
    losses: p.losses,
    winRate: p.winRate,
    trend: p.trend,
    change: p.change,
  }));

  const gamesLabel = gameMode === "set" ? "SETS" : "GAMES";
  const gamesWord = gameMode === "set" ? "sets" : "games";

  const leftMapsTitle =
    mapSortBy === "mode"
      ? "Most Played Modes"
      : mapSortBy === "impact"
      ? "Highest Impact"
      : "Most Played";
  const leftMapsSubtitle =
    mapSortBy === "mode"
      ? `Top 3 modes & Comp maps (${gamesWord}) — ${selectedTeam?.name || ""}`
      : mapSortBy === "impact"
      ? `Top 9 maps by impact — ${selectedTeam?.name || ""}`
      : `Top 9 most played maps (${gamesWord}) — ${selectedTeam?.name || ""}`;

  const rightMapsTitle =
    mapSortBy === "mode"
      ? "Other Modes"
      : mapSortBy === "impact"
      ? "Lowest Impact"
      : "Least Played";
  const rightMapsSubtitle =
    mapSortBy === "mode"
      ? `Remaining Comp modes & maps (${gamesWord}) — ${selectedTeam?.name || ""}`
      : mapSortBy === "impact"
      ? `Lowest impact maps — ${selectedTeam?.name || ""}`
      : `Least played maps (${gamesWord}) — ${selectedTeam?.name || ""}`;

  return (
    <div className="min-h-screen p-4">
      {/* HEADER */}
      <div className="mt-0 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-2">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
              {t("teams.title")}
            </span>{" "}
            <span className="text-white">{t("teams.dashboard")}</span>
          </h1>
          <p className="text-gray-400 text-sm">
            {t("teams.subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Selector BANS / PAIRS */}
          {viewMode === "general" && (
            <div className="flex rounded-xl p-1 border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl shadow-inner h-10 items-center">
              <button
                onClick={() => handleSecondaryViewChange("pairs")}
                className={`px-3 h-full text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                  secondaryView === "pairs"
                    ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-sm border border-[var(--filter-active-border)]"
                    : "text-gray-500 hover:text-white"
                }`}
              >
                {t("teams.pairs")}
              </button>
              <button
                onClick={() => handleSecondaryViewChange("bans")}
                className={`px-3 h-full text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                  secondaryView === "bans"
                    ? "bg-red-500/20 text-red-400 shadow-sm border border-red-500/40 font-black"
                    : "text-gray-500 hover:text-white"
                }`}
              >
                {t("teams.bans")}
              </button>
            </div>
          )}

          {/* Selector General Data / Maps Data */}
          <div className="flex rounded-xl p-1 border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl shadow-inner w-fit h-10 items-center">
            <button
              onClick={() => setViewMode("general")}
              className={`px-4 h-full text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                viewMode === "general"
                  ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                  : "text-gray-500 hover:text-white"
              }`}
            >
              {t("teams.generalData")}
            </button>
            <button
              onClick={() => setViewMode("maps")}
              className={`px-4 h-full text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                viewMode === "maps"
                  ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                  : "text-gray-500 hover:text-white"
              }`}
            >
              {t("teams.mapsData")}
            </button>
          </div>
        </div>
      </div>

      {isInitializing ? (
        <div className="flex items-center justify-center h-[500px]">
          <div className="text-gray-400">{t("teams.loading")}</div>
        </div>
      ) : (
        <div className="flex flex-col xl:flex-row gap-4 w-full">
          {/* ============ SIDEBAR COMPARTIDO (Filtros -> Equipo -> Mapa o Sort By) ============ */}
          <div
            className={`flex-shrink-0 transition-all duration-300 flex flex-col gap-4 ${
              sidebarCollapsed ? "xl:w-14 w-full" : "xl:w-64 w-full"
            }`}
          >
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl flex flex-col w-full shadow-xl">
              <div className="flex items-center justify-between p-4 border-b border-white/10">
                {!sidebarCollapsed && (
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                    {t("common.filters")}
                  </span>
                )}
                <button
                  onClick={() => setSidebarCollapsed((v) => !v)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition-colors hidden xl:flex"
                >
                  {sidebarCollapsed ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronLeft className="w-4 h-4" />
                  )}
                </button>
              </div>

              {!sidebarCollapsed && (
                <div className="p-4 space-y-5 overflow-y-auto">
                  {/* 1. FECHAS + GAME/SET */}
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                      {t("teams.dateRange")}
                    </label>
                    <TimeRangeControl value={timeRange} onChange={setTimeRange} />
                    <div className="flex rounded-xl p-1 border border-white/10 shadow-inner mt-2 w-fit bg-black/40">
                      {(["game", "set"] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => setGameMode(mode)}
                          className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all ${
                            gameMode === mode
                              ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                              : "text-gray-400 hover:text-white"
                          }`}
                        >
                          {mode === "game" ? t("common.gameMode") : `${t("common.setMode")} ★`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2. EQUIPO (con selector de región) */}
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                      {t("common.team")}
                    </label>
                    <div className="flex rounded-xl p-1 border border-white/10 shadow-inner mb-2 flex-wrap bg-black/40">
                      {REGIONS.map((r) => (
                        <button
                          key={r}
                          onClick={() => setRegionFilter(r)}
                          className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
                            regionFilter === r
                              ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                              : "text-gray-400 hover:text-white"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <TeamSelector
                      teams={teamsInRegion}
                      selectedTeam={selectedTeam}
                      onSelectTeam={setSelectedTeam}
                    />
                  </div>

                  {/* 3. MAPA (solo General Data) O SORT BY (solo Maps Data) */}
                  {viewMode === "general" ? (
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                        Map
                      </label>
                      <MapSelector
                        maps={maps}
                        selectedMap={selectedMap}
                        onSelectMap={setSelectedMap}
                        variant="compact"
                      />

                      <div className="mt-3 relative aspect-[3/4] w-full rounded-xl overflow-hidden border border-white/10 bg-black/40 shadow-inner group">
                        <img
                          src={
                            selectedMap &&
                            selectedMap.name.toLowerCase().trim() !== "all"
                              ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
                              : "/maps/all.png"
                          }
                          alt={selectedMap ? selectedMap.name : "All Maps"}
                          className={`h-full w-full ${
                            selectedMap &&
                            selectedMap.name.toLowerCase().trim() !== "all"
                              ? "object-contain p-2"
                              : "object-cover opacity-85"
                          }`}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = "/maps/all.png";
                          }}
                        />
                        <button
                          className="absolute top-3 right-3 z-30 p-2 backdrop-blur-md border border-white/20 rounded-xl text-white opacity-0 group-hover:opacity-100 transition-all hover:border-primary shadow-xl"
                          onClick={() => setIsMapMaximized(true)}
                          title="Expand map"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <div className="absolute bottom-3 left-3 right-3 backdrop-blur-md border border-primary/20 p-3 rounded-xl bg-black/40">
                          <div className="text-xs font-bold text-white uppercase tracking-tight">
                            {selectedMap ? selectedMap.name : "All Maps"}
                          </div>
                          <div className="text-[9px] text-primary font-black uppercase tracking-widest">
                            {selectedMap ? selectedMap.mode : "All Modes"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                        Sort By
                      </label>
                      <div className="flex flex-col gap-1.5 rounded-xl p-1.5 border border-white/10 shadow-inner bg-black/40">
                        {(
                          [
                            { id: "games" as const, label: gamesLabel },
                            { id: "mode" as const, label: "MODE" },
                            { id: "impact" as const, label: "IMPACT" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            onClick={() => setMapSortBy(opt.id)}
                            className={`w-full px-3 py-2 text-[10px] font-black rounded-lg transition-all uppercase tracking-wider text-left flex items-center justify-between ${
                              mapSortBy === opt.id
                                ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                                : "text-gray-400 hover:text-white hover:bg-white/5 border border-transparent"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {mapSortBy === opt.id && (
                              <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ============ CONTENIDO PRINCIPAL ============ */}
          {viewMode === "general" ? (
            <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.8fr_0.8fr_0.8fr_2.4fr] gap-4 items-start">
              {/* WITH */}
              <div className="flex flex-col gap-4 w-full">
                <Panel
                  icon={<Shield className="w-4 h-4 text-primary" />}
                  title={t("teams.mostPicked")}
                  subtitle={t("teams.mostPickedDesc")}
                  onZoom={() => setZoomPanel("with")}
                  heightFull={true}
                >
                  <div className="flex-1 flex flex-col">
                    <RankedStatsTable
                      data={withTop30}
                      isLoading={isLoading}
                      totalGamesForPickRate={brawlerStats?.overall.totalGames}
                      gamesLabel={gamesLabel}
                    />
                  </div>
                </Panel>
              </div>

              {/* AGAINST (Countered By) + WINRATE UNDERNEATH */}
              <div className="flex flex-col gap-4 w-full">
                <Panel
                  icon={<Swords className="w-4 h-4 text-primary" />}
                  title={t("teams.counteredBy")}
                  subtitle={t("teams.counteredByDesc")}
                  onZoom={() => setZoomPanel("against")}
                  heightFull={true}
                >
                  <div className="flex-1 flex flex-col">
                    <RankedStatsTable
                      data={againstTop30}
                      isLoading={isLoading}
                      gamesLabel={gamesLabel}
                    />
                  </div>
                </Panel>

                {/* Win Rate on Map stats card */}
                <div className="bg-[#0c1017]/70 border border-white/10 p-4 rounded-xl flex items-center justify-between shadow-xl">
                  <div>
                    <div className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">
                      {t("brawlers.winRateOn", { map: selectedMap?.name || t("common.allMaps") })}
                    </div>
                    <div
                      className={`text-2xl font-black mt-1 ${
                        brawlerStats
                          ? getWinRateColor(brawlerStats.overall.winRate)
                          : "text-primary"
                      }`}
                    >
                      {brawlerStats
                        ? `${brawlerStats.overall.winRate.toFixed(1)}%`
                        : "—"}
                    </div>
                  </div>
                  <Trophy className="w-6 h-6 text-primary/50" />
                </div>
              </div>

              {/* PAIRS O BANS + GAMES PLAYED UNDERNEATH */}
              <div className="flex flex-col gap-4 w-full">
                {secondaryView === "pairs" ? (
                  <Panel
                    icon={<Users className="w-4 h-4 text-primary" />}
                    title={t("teams.bestPairs")}
                    subtitle={t("teams.bestPairsDesc")}
                    onZoom={() => setZoomPanel("pairs")}
                    heightFull={true}
                  >
                    <div className="flex-1 flex flex-col">
                      <RankedStatsTable
                        data={pairsAsMatchup}
                        isLoading={pairsLoading}
                        isPairs={true}
                        gamesLabel={gamesLabel}
                      />
                    </div>
                  </Panel>
                ) : (
                  <Panel
                    icon={<Shield className="w-4 h-4 text-red-400" />}
                    title={t("teams.mostBanned")}
                    subtitle={t("teams.mostBannedDesc")}
                    onZoom={() => setZoomPanel("bans")}
                    heightFull={true}
                  >
                    <div className="flex-1 flex flex-col">
                      <RankedStatsTable
                        data={bans}
                        isLoading={pairsLoading}
                        isBans={true}
                        showBanRate={true}
                        gamesLabel={gamesLabel}
                      />
                    </div>
                  </Panel>
                )}

                {/* Games Played stats card */}
                <div className="bg-[#0c1017]/70 border border-white/10 p-4 rounded-xl flex items-center justify-between shadow-xl">
                  <div>
                    <div className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">
                      {gameMode === "set" ? t("brawlers.setsPlayed") : t("brawlers.gamesPlayed")}
                    </div>
                    <div className="text-2xl font-black text-white mt-1">
                      {brawlerStats
                        ? brawlerStats.overall.totalGames.toLocaleString()
                        : "—"}
                    </div>
                  </div>
                  <Activity className="w-6 h-6 text-primary/50" />
                </div>
              </div>

              {/* FULL SETS */}
              <div className="flex flex-col gap-4 w-full">
                <Panel
                  icon={<Layers className="w-4 h-4 text-primary" />}
                  title={t("teams.fullSets")}
                  subtitle={t("teams.fullSetsDesc")}
                  onZoom={() => setZoomPanel("sets")}
                  heightFull={true}
                >
                  <div className="flex-1 flex flex-col">
                    <FullSetsTable
                      data={sets}
                      isLoading={setsLoading}
                      itemsPerPage={15}
                      variant="team"
                    />
                  </div>
                </Panel>
              </div>
            </div>
          ) : (
            /* ============ MAPS DATA: MOST PLAYED (9) | LEAST PLAYED (9) | GAMEMODES (6) ============ */
            <div className="flex-1 min-w-0 grid grid-cols-1 lg:grid-cols-[1.15fr_1.15fr_0.75fr] gap-4 items-stretch">
              <Panel
                icon={<TrendingUp className="w-4 h-4 text-primary" />}
                title={leftMapsTitle}
                subtitle={leftMapsSubtitle}
                onZoom={mapSortBy !== "mode" ? () => setZoomPanel("maps-most") : undefined}
                heightFull={true}
              >
                {mapSortBy === "mode" ? (
                  <ModeGroupedMapsList
                    groups={top3ModeGroups}
                    availableMaps={maps}
                    gamesLabel={gamesLabel}
                    isLoading={mapsDataLoading}
                  />
                ) : (
                  <MapRankedList
                    data={mostPlayedMaps}
                    availableMaps={maps}
                    gamesLabel={gamesLabel}
                    isLoading={mapsDataLoading}
                    fixedRows={9}
                    emptyLabel="No maps recorded for this selection"
                  />
                )}
              </Panel>

              <Panel
                icon={<TrendingDown className="w-4 h-4 text-red-400" />}
                title={rightMapsTitle}
                subtitle={rightMapsSubtitle}
                onZoom={mapSortBy !== "mode" ? () => setZoomPanel("maps-least") : undefined}
                heightFull={true}
              >
                {mapSortBy === "mode" ? (
                  <ModeGroupedMapsList
                    groups={bottom3ModeGroups}
                    availableMaps={maps}
                    gamesLabel={gamesLabel}
                    isLoading={mapsDataLoading}
                  />
                ) : (
                  <MapRankedList
                    data={leastPlayedMaps}
                    availableMaps={maps}
                    gamesLabel={gamesLabel}
                    isLoading={mapsDataLoading}
                    fixedRows={9}
                    ranks={leastPlayedRanks}
                    emptyLabel="No additional maps recorded"
                  />
                )}
              </Panel>

              <Panel
                icon={<Gamepad2 className="w-4 h-4 text-primary" />}
                title={t("teams.gamemodes")}
                subtitle={t("teams.modeBreakdown", { unit: gamesWord, team: selectedTeam?.name || "" })}
                heightFull={true}
              >
                <GamemodesRankedList
                  data={gamemodeStats}
                  gamesLabel={gamesLabel}
                  isLoading={mapsDataLoading}
                />
              </Panel>
            </div>
          )}
        </div>
      )}

      {/* Map zoom */}
      {isMapMaximized && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-xl flex items-center justify-center p-4 md:p-12 bg-black/70"
          onClick={() => setIsMapMaximized(false)}
        >
          <button
            className="absolute top-8 right-8 p-3 rounded-full group"
            onClick={() => setIsMapMaximized(false)}
          >
            <CloseIcon className="w-6 h-6 text-white group-hover:scale-110 transition-transform" />
          </button>
          <img
            src={
              selectedMap && selectedMap.name.toLowerCase().trim() !== "all"
                ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
                : "/maps/all.png"
            }
            alt={selectedMap ? selectedMap.name : "All Maps"}
            className="max-h-full max-w-full object-contain drop-shadow-[0_0_50px_rgba(var(--color-primary-rgb),0.3)]"
          />
        </div>
      )}

      {/* Zoom modals */}
      <ZoomModal
        isOpen={zoomPanel === "with"}
        onClose={() => setZoomPanel(null)}
        title="Most Picked"
      >
        <RankedStatsTable
          data={withTop30}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          gamesLabel={gamesLabel}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "against"}
        onClose={() => setZoomPanel(null)}
        title="Countered By"
      >
        <RankedStatsTable
          data={againstTop30}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          gamesLabel={gamesLabel}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "pairs"}
        onClose={() => setZoomPanel(null)}
        title="Best Pairs"
      >
        <RankedStatsTable
          data={pairsAsMatchup}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          isPairs={true}
          gamesLabel={gamesLabel}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "bans"}
        onClose={() => setZoomPanel(null)}
        title="Most Banned"
      >
        <RankedStatsTable
          data={bans}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          isBans={true}
          showBanRate={true}
          gamesLabel={gamesLabel}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "sets"}
        onClose={() => setZoomPanel(null)}
        title="Full Sets"
      >
        <FullSetsTable data={sets} itemsPerPage={30} isZoomed={true} />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "maps-most"}
        onClose={() => setZoomPanel(null)}
        title={`${leftMapsTitle} — ${selectedTeam?.name || ""}`}
      >
        <MapRankedList
          data={sortedMapsDesc}
          availableMaps={maps}
          gamesLabel={gamesLabel}
          isLoading={mapsDataLoading}
          fixedRows={0}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "maps-least"}
        onClose={() => setZoomPanel(null)}
        title={`${rightMapsTitle} — ${selectedTeam?.name || ""}`}
      >
        <MapRankedList
          data={[...sortedMapsDesc].reverse()}
          availableMaps={maps}
          gamesLabel={gamesLabel}
          isLoading={mapsDataLoading}
          fixedRows={0}
          ranks={sortedMapsDesc.map((_, idx) => sortedMapsDesc.length - idx)}
        />
      </ZoomModal>
    </div>
  );
}

// update v1.2
