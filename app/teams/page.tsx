"use client";

import { useState, useEffect, useCallback, ReactNode } from "react";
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
  BarChart3,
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
import MapMatchupTable from "@/components/analytics/MapMatchupTable";
import FullSetsTable from "@/components/analytics/FullSetsTable";
import TimeRangeControl, {
  TimeRangeValue,
} from "@/components/analytics/TimeRangeControl";
import ZoomModal from "@/components/analytics/ZoomModal";
import { getAllTeams, getTeamsByRegion, Team, REGIONS } from "@/lib/teams";
import type { Map as MapType, MatchupStats } from "@/types/brawlers";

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
   VUE : GENERAL DATA (analyse d'un mapa concreto para un equipo)
   ============================================================ */

function GeneralDataView({
  secondaryView = "pairs",
}: {
  secondaryView?: "pairs" | "bans";
}) {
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
  const [isLoading, setIsLoading] = useState(false);
  const [brawlerStats, setBrawlerStats] = useState<BrawlerStats | null>(null);

  const [pairs, setPairs] = useState<PairStat[]>([]);
  const [bans, setBans] = useState<MatchupStats[]>([]);
  const [pairsLoading, setPairsLoading] = useState(false);

  const [sets, setSets] = useState<TeamGameRow[]>([]);
  const [setsLoading, setSetsLoading] = useState(false);

  const [zoomPanel, setZoomPanel] = useState<string | null>(null);

  // Chargement initial des équipes y mapas con persistencia
  useEffect(() => {
    async function init() {
      setIsInitializing(true);
      const allTeams = getAllTeams();
      const availableMaps = await getAvailableMaps();
      setTeams(allTeams);
      setMaps(availableMaps);

      const cachedTeamId = localStorage.getItem("teams_selectedTeamId");
      const cachedMapId = localStorage.getItem("teams_selectedMapId");
      const cachedTimeRange = localStorage.getItem("teams_timeRange");
      const cachedGameMode = localStorage.getItem("teams_gameMode");
      const cachedRegion = localStorage.getItem("teams_regionFilter");

      if (cachedRegion) setRegionFilter(cachedRegion);

      if (cachedTeamId) {
        const team = allTeams.find(t => t.name === cachedTeamId);
        if (team) setSelectedTeam(team);
        else if (allTeams.length > 0) setSelectedTeam(allTeams[0]);
      } else if (allTeams.length > 0) {
        setSelectedTeam(allTeams[0]);
      }

      if (cachedMapId === "all") {
        setSelectedMap(null);
      } else if (cachedMapId) {
        const map = availableMaps.find(m => String(m.id) === cachedMapId || m.name === cachedMapId);
        if (map) setSelectedMap(map);
        else if (availableMaps.length > 0) setSelectedMap(availableMaps[0]);
      } else if (availableMaps.length > 0) {
        setSelectedMap(availableMaps[0]);
      }

      if (cachedTimeRange) {
        try {
          setTimeRange(JSON.parse(cachedTimeRange));
        } catch (e) {
          setTimeRange(DEFAULT_TIME_RANGE);
        }
      }

      if (cachedGameMode === "game" || cachedGameMode === "set") {
        setGameMode(cachedGameMode);
      }

      setIsInitializing(false);
    }
    init();
  }, []);

  // Guardar selecciones en localStorage
  useEffect(() => {
    if (selectedTeam) {
      localStorage.setItem("teams_selectedTeamId", selectedTeam.name);
    }
  }, [selectedTeam]);

  useEffect(() => {
    if (isInitializing) return;
    localStorage.setItem("teams_selectedMapId", selectedMap ? String(selectedMap.id) : "all");
  }, [selectedMap, isInitializing]);

  useEffect(() => {
    localStorage.setItem("teams_timeRange", JSON.stringify(timeRange));
  }, [timeRange]);

  useEffect(() => {
    localStorage.setItem("teams_gameMode", gameMode);
  }, [gameMode]);

  useEffect(() => {
    localStorage.setItem("teams_regionFilter", regionFilter);
  }, [regionFilter]);

  // Si cambia la región y el equipo actual ya no pertenece a ella, elegir otro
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

  const runAnalysis = useCallback(async () => {
    if (!selectedTeam) return;

    const commonParams = {
      playerTags: selectedTeam.players.map((p) => p.TAG).filter(t => t && t.trim() !== ""),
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

  useEffect(() => {
    if (!isInitializing && selectedTeam) runAnalysis();
  }, [isInitializing, runAnalysis]);

  // Top 30 (with/against ya vienen ordenados por nº de partidas desde el RPC)
  const withTop30 = (brawlerStats?.with || []).slice(0, 30);
  const againstTop30 = (brawlerStats?.against || []).slice(0, 30);

  // Adaptamos las parejas al formato de fila que usa RankedStatsTable (brawlerIds[2])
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

  if (isInitializing) {
    return (
      <div className="flex items-center justify-center h-[500px]">
        <div className="text-gray-400">Loading teams…</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col xl:flex-row gap-4 w-full">
      {/* ============ SIDEBAR (Filtros -> Equipo -> Mapa) ============ */}
      <div
        className={`flex-shrink-0 transition-all duration-300 flex flex-col gap-4 ${
          sidebarCollapsed ? "xl:w-14 w-full" : "xl:w-64 w-full"
        }`}
      >
        {/* FILTERS CARD */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl flex flex-col w-full shadow-xl">
          <div className="flex items-center justify-between p-4 border-b border-white/10">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                Filters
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
              {/* 1. FECHAS */}
              <div>
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                  Date Range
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
                      {mode === "game" ? "GAME" : "SET ★"}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. EQUIPO (con selector de región) */}
              <div>
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                  Team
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

              {/* 3. MAPA (selector + preview grande, como en /maps) */}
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
                      selectedMap && selectedMap.name.toLowerCase().trim() !== "all"
                        ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
                        : "/maps/all.png"
                    }
                    alt={selectedMap ? selectedMap.name : "All Maps"}
                    className={`h-full w-full ${
                      selectedMap && selectedMap.name.toLowerCase().trim() !== "all"
                        ? "object-contain p-2"
                        : "object-cover opacity-85"
                    }`}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "/maps/default.jpg";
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
            </div>
          )}
        </div>
      </div>

      {/* ============ CONTENIDO (With -> Against -> Pairs -> Sets) ============ */}
      <div className="flex-1 min-w-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.8fr_0.8fr_0.8fr_2.4fr] gap-4 items-start">
        {/* WITH */}
        <div className="flex flex-col gap-4 w-full">
          <Panel
            icon={<Shield className="w-4 h-4 text-primary" />}
            title="Most Picked"
            subtitle="Brawlers picked by this team"
            onZoom={() => setZoomPanel("with")}
            heightFull={true}
          >
            <div className="flex-1 flex flex-col">
              <RankedStatsTable
              data={withTop30}
              isLoading={isLoading}
              totalGamesForPickRate={brawlerStats?.overall.totalGames}
              gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
              />
            </div>
          </Panel>
        </div>

        {/* AGAINST (Countered By) + WINRATE UNDERNEATH */}
        <div className="flex flex-col gap-4 w-full">
          <Panel
            icon={<Swords className="w-4 h-4 text-primary" />}
            title="Countered By"
            subtitle="Opponent brawlers played against this team"
            onZoom={() => setZoomPanel("against")}
            heightFull={true}
          >
            <div className="flex-1 flex flex-col">
              <RankedStatsTable
              data={againstTop30}
              isLoading={isLoading}
              gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
              />
            </div>
          </Panel>

          {/* Win Rate on Map stats card */}
          <div className="bg-[#0c1017]/70 border border-white/10 p-4 rounded-xl flex items-center justify-between shadow-xl">
            <div>
              <div className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">
                Win Rate on {selectedMap?.name || "All Maps"}
              </div>
              <div className={`text-2xl font-black mt-1 ${brawlerStats ? getWinRateColor(brawlerStats.overall.winRate) : "text-primary"}`}>
                {brawlerStats ? `${brawlerStats.overall.winRate.toFixed(1)}%` : "—"}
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
              title="Best Pairs"
              subtitle="Most used brawler duos by this team"
              onZoom={() => setZoomPanel("pairs")}
              heightFull={true}
            >
              <div className="flex-1 flex flex-col">
                <RankedStatsTable
                  data={pairsAsMatchup}
                  isLoading={pairsLoading}
                  isPairs={true}
                  gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                />
              </div>
            </Panel>
          ) : (
            <Panel
              icon={<Shield className="w-4 h-4 text-red-400" />}
              title="Most Banned"
              subtitle="Brawlers banned by this team"
              onZoom={() => setZoomPanel("bans")}
              heightFull={true}
            >
              <div className="flex-1 flex flex-col">
                <RankedStatsTable
                  data={bans}
                  isLoading={pairsLoading}
                  isBans={true}
                  gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                />
              </div>
            </Panel>
          )}

          {/* Games Played stats card */}
          <div className="bg-[#0c1017]/70 border border-white/10 p-4 rounded-xl flex items-center justify-between shadow-xl">
            <div>
              <div className="text-[10px] text-gray-400 uppercase font-bold tracking-widest">
                Games Played
              </div>
              <div className="text-2xl font-black text-white mt-1">
                {brawlerStats ? brawlerStats.overall.totalGames.toLocaleString() : "—"}
              </div>
            </div>
            <Activity className="w-6 h-6 text-primary/50" />
          </div>
        </div>

        {/* FULL SETS */}
        <div className="flex flex-col gap-4 w-full">
          <Panel
            icon={<Layers className="w-4 h-4 text-primary" />}
            title="Full Sets"
            subtitle="Every game: our 3 picks, opponent (by tag) and result"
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

      {/* Zoom modals de los 4 paneles */}
      <ZoomModal
        isOpen={zoomPanel === "with"}
        onClose={() => setZoomPanel(null)}
        title="Most Picked"
      >
        <RankedStatsTable
          data={withTop30}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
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
          gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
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
          gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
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
          gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "sets"}
        onClose={() => setZoomPanel(null)}
        title="Full Sets"
      >
        <FullSetsTable data={sets} itemsPerPage={30} isZoomed={true} />
      </ZoomModal>
    </div>
  );
}

/* Panel reutilizable: tarjeta con cabecera + lista con scroll (top 30) */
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
  onZoom: () => void;
  children: ReactNode;
  heightFull?: boolean;
}) {
  return (
    <div className={`rounded-xl border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl flex flex-col shadow-xl ${heightFull ? 'h-full' : ''}`}>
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
        <button
          onClick={onZoom}
          className="p-1.5 hover:bg-gray-700/50 rounded-lg flex-shrink-0"
        >
          <ZoomIn className="w-4 h-4 text-gray-400" />
        </button>
      </div>
      <div className={`p-3 ${heightFull ? 'flex-1 min-h-0' : ''}`}>{children}</div>
    </div>
  );
}

/* ============================================================
   VUE : MAPS DATA (todas las mapas jugadas por el equipo)
   ============================================================ */

function MapsDataView() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [maps, setMaps] = useState<MapType[]>([]);
  const [timeRange, setTimeRange] = useState<TimeRangeValue>(DEFAULT_TIME_RANGE);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [stats, setStats] = useState<BrawlerStats | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    async function init() {
      setIsInitializing(true);
      const allTeams = getAllTeams();
      const availableMaps = await getAvailableMaps();
      setTeams(allTeams);
      setMaps(availableMaps);
      if (allTeams.length > 0) setSelectedTeam(allTeams[0]);
      setIsInitializing(false);
    }
    init();
  }, []);

  const runAnalysis = useCallback(async () => {
    if (!selectedTeam) return;
    setIsLoading(true);
    try {
      const result = await calculateTeamStats({
        playerTags: selectedTeam.players.map((p) => p.TAG).filter(t => t && t.trim() !== ""),
        teamName: selectedTeam.name,
        mapName: "all",
        region: "ALL",
        days: daysFromRange(timeRange),
        startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
        endDate:
          timeRange.mode === "custom" ? timeRange.endDate || undefined : undefined,
      });
      setStats(result);
    } catch (error) {
      console.error("Maps data error:", error);
      setStats(null);
    } finally {
      setIsLoading(false);
    }
  }, [selectedTeam, timeRange]);

  useEffect(() => {
    if (!isInitializing && selectedTeam) runAnalysis();
  }, [isInitializing, runAnalysis]);

  if (isInitializing) {
    return (
      <div className="flex items-center justify-center h-[500px]">
        <div className="text-gray-400">Loading teams…</div>
      </div>
    );
  }

  return (
    <div className="rounded-[2rem] border border-primary/20 bg-primary/5 backdrop-blur-xl flex flex-col">
      {/* Console: solo rango de fechas + selector de equipo */}
      <div className="p-4 border-b border-primary/10 flex flex-col md:flex-row md:items-center gap-4 justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-5 h-5 text-primary flex-shrink-0" />
          <div className="min-w-0">
            <h2 className="text-lg font-black text-white uppercase tracking-tight truncate">
              {selectedTeam?.name || "—"}
            </h2>
            <p className="text-[10px] text-gray-500 uppercase tracking-widest">
              All maps performance
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <TimeRangeControl value={timeRange} onChange={setTimeRange} />
          <div className="w-56">
            <TeamSelector
              teams={teams}
              selectedTeam={selectedTeam}
              onSelectTeam={setSelectedTeam}
            />
          </div>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-end mb-2">
          <button
            onClick={() => setZoomOpen(true)}
            className="p-1.5 hover:bg-gray-700/50 rounded-lg"
          >
            <ZoomIn className="w-4 h-4 text-gray-400" />
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          <MapMatchupTable
            data={stats?.mapStats || []}
            availableMaps={maps}
            compact
            isLoading={isLoading}
          />
        </div>
      </div>

      <ZoomModal
        isOpen={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={`Most Played Maps — ${selectedTeam?.name || ""}`}
      >
        <MapMatchupTable data={stats?.mapStats || []} availableMaps={maps} compact={false} />
      </ZoomModal>
    </div>
  );
}

/* ============================================================
   PAGE
   ============================================================ */

export default function TeamsPage() {
  const [viewMode, setViewMode] = useState<"general" | "maps">("general");
  const [secondaryView, setSecondaryView] = useState<"pairs" | "bans">("pairs");

  useEffect(() => {
    const cachedView = localStorage.getItem("teams_secondaryView");
    if (cachedView === "pairs" || cachedView === "bans") {
      setSecondaryView(cachedView);
    }
  }, []);

  const handleSecondaryViewChange = (mode: "pairs" | "bans") => {
    setSecondaryView(mode);
    localStorage.setItem("teams_secondaryView", mode);
  };

  return (
    <div className="min-h-screen p-4">
      <div className="mt-0 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-2">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
              Teams
            </span>{" "}
            <span className="text-white">Dashboard</span>
          </h1>
          <p className="text-gray-400 text-sm">
            Real-time analytics and performance metrics for team combinations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Selector BANS / PAIRS */}
          {viewMode === "general" && (
            <div className="flex rounded-xl p-1 border border-primary/20 bg-primary/5 shadow-inner h-10 items-center">
              <button
                onClick={() => handleSecondaryViewChange("pairs")}
                className={`px-3 h-full text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                  secondaryView === "pairs"
                    ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-sm border border-[var(--filter-active-border)]"
                    : "text-gray-500 hover:text-white"
                }`}
              >
                PAIRS
              </button>
              <button
                onClick={() => handleSecondaryViewChange("bans")}
                className={`px-3 h-full text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                  secondaryView === "bans"
                    ? "bg-red-500/20 text-red-400 shadow-sm border border-red-500/40 font-black"
                    : "text-gray-500 hover:text-white"
                }`}
              >
                BANS
              </button>
            </div>
          )}

          {/* Selector General Data / Maps Data */}
          <div className="flex rounded-xl p-1 border border-primary/20 shadow-inner bg-primary/5 w-fit">
            <button
              onClick={() => setViewMode("general")}
              className={`px-4 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                viewMode === "general"
                  ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                  : "text-gray-500 hover:text-white"
              }`}
            >
              General Data
            </button>
            <button
              onClick={() => setViewMode("maps")}
              className={`px-4 py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all ${
                viewMode === "maps"
                  ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                  : "text-gray-500 hover:text-white"
              }`}
            >
              Maps Data
            </button>
          </div>
        </div>
      </div>

      {viewMode === "general" ? <GeneralDataView secondaryView={secondaryView} /> : <MapsDataView />}
    </div>
  );
}

// update v1.1
