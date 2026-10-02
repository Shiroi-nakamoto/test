"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Shield,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X as CloseIcon,
  Trophy,
  Activity,
  Layers,
  Swords,
  Target
} from "lucide-react";

import { getAvailableMaps } from "@/lib/analytics/calculations";
import { getAllTeams, Team } from "@/lib/teams";
import { getAllBrawlers } from "@/lib/brawlers";
import type { Map } from "@/types/brawlers";
import type { SimpleBrawler } from "@/components/analytics/BrawlerSelector";

import TeamSelector from "@/components/analytics/TeamSelector";
import BrawlerSelector from "@/components/analytics/BrawlerSelector";
import MapSelector from "@/components/analytics/MapSelector";
import TimeRangeControl, {
  TimeRangeValue,
} from "@/components/analytics/TimeRangeControl";

function daysFromRange(range: TimeRangeValue): number | undefined {
  if (range.mode !== "days") return undefined;
  const n = parseInt(range.days, 10);
  return n > 0 ? n : undefined;
}
import RankedStatsTable from "@/components/analytics/RankedStatsTable";
import FullSetsTable from "@/components/analytics/FullSetsTable";
import ZoomModal from "@/components/analytics/ZoomModal";
import ConsoleModal from "@/components/analytics/ConsoleModal";

import { getPredictionMatchups, PredictionMatchupStats } from "@/lib/analytics/predictionDeepDive";

function getWinRateColor(rate: number) {
  if (rate >= 60) return "text-green-400";
  if (rate >= 50) return "text-yellow-400";
  if (rate >= 40) return "text-orange-400";
  return "text-red-400";
}

function Panel({
  icon,
  title,
  subtitle,
  headerRight,
  children,
  onZoom,
  heightFull = false,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  subtitle: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  onZoom?: () => void;
  heightFull?: boolean;
}) {
  return (
    <div
      className={`bg-primary/5 backdrop-blur-xl border border-primary/20 rounded-3xl overflow-hidden flex flex-col relative group ${
        heightFull ? "h-full" : ""
      }`}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-black/40 pointer-events-none" />
      <div className="relative z-10 flex flex-col h-full">
        <div className="p-4 border-b border-primary/10 flex justify-between items-center bg-black/20">
          <div className="flex gap-3 items-center">
            <div className="p-2 bg-primary/10 rounded-xl">{icon}</div>
            <div>
              <h2 className="font-black text-white text-sm uppercase tracking-widest">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[9px] font-bold text-gray-500 uppercase tracking-widest mt-1">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            {headerRight}
            {onZoom && (
              <button
                onClick={onZoom}
                className="p-1.5 text-gray-500 hover:text-white bg-black/20 hover:bg-primary/20 rounded-lg transition-colors border border-white/5"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="p-4 flex-1 flex flex-col min-h-0">{children}</div>
      </div>
    </div>
  );
}

export default function PredictionDashboardPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);

  const [maps, setMaps] = useState<Map[]>([]);
  const [selectedMap, setSelectedMap] = useState<Map | null>(null);

  const [brawlers, setBrawlers] = useState<SimpleBrawler[]>([]);
  const [selectedBrawler, setSelectedBrawler] = useState<SimpleBrawler | null>(null);

  const [timeRange, setTimeRange] = useState<TimeRangeValue>({
    mode: "days",
    days: "30",
    startDate: "",
    endDate: "",
  });
  const [gameMode, setGameMode] = useState<"game" | "set">("set");

  const [predictionMode, setPredictionMode] = useState<"against" | "with">("against");

  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  const [stats, setStats] = useState<PredictionMatchupStats | null>(null);

  // UI state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [zoomPanel, setZoomPanel] = useState<string | null>(null);
  const [isConsoleOpen, setIsConsoleOpen] = useState(false);
  const [isMapMaximized, setIsMapMaximized] = useState(false);

  useEffect(() => {
    async function loadInitial() {
      setTeams(getAllTeams());
      setBrawlers(getAllBrawlers());
      setMaps(await getAvailableMaps());
      setIsInitializing(false);
    }
    loadInitial();
  }, []);

  const [debugError, setDebugError] = useState<string | null>(null);

  const runAnalysis = useCallback(async () => {
    if (!selectedTeam || !selectedBrawler) return;

    setIsLoading(true);
    setDebugError(null);
    try {
      const result = await getPredictionMatchups(
        {
          playerTags: selectedTeam.players.map(p => p.TAG).filter(t => t && t.trim() !== ""),
          mapName: selectedMap?.name || "all",
          days: daysFromRange(timeRange),
          startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
          endDate: timeRange.mode === "custom" ? timeRange.endDate : undefined,
          decisiveOnly: gameMode === "set",
        },
        selectedBrawler.id,
        predictionMode,
        30
      );
      setStats(result as any);
    } catch (error: any) {
      console.error("[PREDICTION ERROR]", error);
      setDebugError(error?.stack || error?.message || String(error));
      setStats(null);
    } finally {
      setIsLoading(false);
    }
  }, [
    selectedTeam,
    selectedBrawler,
    selectedMap,
    timeRange,
    gameMode,
    predictionMode,
  ]);

  useEffect(() => {
    if (!isInitializing && selectedTeam && selectedBrawler) {
      runAnalysis();
    }
  }, [isInitializing, runAnalysis]);

  if (isInitializing) {
    return (
      <div className="flex items-center justify-center h-[500px]">
        <div className="text-gray-400">Loading Prediction Dashboard...</div>
      </div>
    );
  }

  const globalWinRate =
    stats && stats.totalGames > 0
      ? (stats.games.filter((g) => g.won).length / stats.totalGames) * 100
      : 0;

  return (
    <div className="min-h-screen p-4 flex flex-col">
      {/* Header aligned like Teams Dashboard */}
      <div className="mt-0 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-2">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary uppercase">
              Prediction
            </span>{" "}
            <span className="text-white uppercase">Dashboard</span>
          </h1>
          <p className="text-gray-400 text-sm">
            Analyze what a specific team picks based on specific brawler matchups
          </p>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-4 w-full flex-1 min-h-0">
        {/* ============ SIDEBAR (Filters -> Team -> Brawler -> Map) ============ */}
        <div
          className={`flex-shrink-0 transition-all duration-300 flex flex-col gap-4 ${
            sidebarCollapsed ? "xl:w-14 w-full" : "xl:w-64 w-full"
          }`}
        >
          <div className="border border-primary/20 rounded-[2rem] bg-primary/5 backdrop-blur-xl flex flex-col w-full h-full max-h-[85vh]">
            <div className="flex items-center justify-between p-4 border-b border-primary/10">
              {!sidebarCollapsed && (
                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">
                  Filters
                </span>
              )}
              <button
                onClick={() => setSidebarCollapsed((v) => !v)}
                className="p-1.5 rounded-lg hover:bg-primary/10 text-gray-500 hover:text-primary transition-colors hidden xl:flex"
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
                {/* DATE & MODE — combined */}
                <div>
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 block">
                    Date Range &amp; Mode
                  </label>
                  <TimeRangeControl value={timeRange} onChange={setTimeRange} />
                  <div className="flex rounded-xl p-1 border border-primary/20 shadow-inner mt-2 w-fit">
                    {(["game", "set"] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setGameMode(mode)}
                        className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all ${
                          gameMode === mode
                            ? "bg-[var(--filter-active-bg,rgba(255,255,255,0.1))] text-[var(--filter-active-text,white)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border,rgba(255,255,255,0.2))]"
                            : "text-gray-500 hover:text-white"
                        }`}
                      >
                        {mode === "game" ? "GAME" : "SET ★"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* TEAM SELECTOR */}
                <div>
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 block">
                    Select Team
                  </label>
                  <TeamSelector
                    teams={teams}
                    selectedTeam={selectedTeam}
                    onSelectTeam={setSelectedTeam}
                    variant="compact"
                  />
                </div>

                {/* MAP SELECTOR + PREVIEW */}
                <div>
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 block">
                    Target Brawler
                  </label>
                  <BrawlerSelector
                    brawlers={brawlers}
                    selectedBrawlers={selectedBrawler ? [selectedBrawler] : []}
                    onSelectBrawlers={(selected) => {
                      if (selected.length > 0) {
                        setSelectedBrawler(selected[0]);
                      } else {
                        setSelectedBrawler(null);
                      }
                    }}
                    max={1}
                  />
                </div>

                {/* MAP SELECTOR + PREVIEW */}
                <div>
                  <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 block">
                    Select A Map
                  </label>
                  <MapSelector
                    maps={maps}
                    selectedMap={selectedMap}
                    onSelectMap={setSelectedMap}
                    variant="compact"
                  />

                  <div className="mt-3 relative aspect-[4/5] max-h-[240px] w-full rounded-[1.5rem] overflow-hidden border border-primary/20 bg-black/40 shadow-inner group flex justify-center">
                    {selectedMap ? (
                      <>
                        <img
                          src={
                            selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
                          }
                          alt={selectedMap.name}
                          className="h-full w-full object-contain p-2"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              "/maps/default.jpg";
                          }}
                        />
                        <button
                          className="absolute top-3 right-3 z-30 p-2 backdrop-blur-md border border-white/20 rounded-xl text-white opacity-0 group-hover:opacity-100 transition-all hover:border-primary shadow-xl"
                          onClick={() => setIsMapMaximized(true)}
                          title="Expand map"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <div className="absolute bottom-3 left-3 right-3 backdrop-blur-md border border-primary/20 p-3 rounded-xl flex items-center justify-between">
                          <div>
                            <div className="text-[9px] text-primary font-black uppercase tracking-widest">
                              {selectedMap.mode}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-gray-600 text-xs">
                        Select a map
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ============ MAIN CONTENT ============ */}
        <div className="flex-1 flex flex-col min-w-0 max-w-full relative z-10 max-h-[85vh]">
          {!selectedTeam ? (
            <div className="flex-1 flex flex-col items-center justify-center border border-primary/20 rounded-3xl bg-primary/5 backdrop-blur-sm min-h-[400px]">
              <Target className="w-16 h-16 text-primary/30 mb-4" />
              <h2 className="text-xl font-bold text-white mb-2">
                Select a Team
              </h2>
              <p className="text-gray-400 text-sm max-w-md text-center">
                Choose a team from the sidebar to analyze their draft patterns and matchups.
              </p>
            </div>
          ) : (
            <div
              className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-0 items-stretch"
            >
              {/* PICKS */}
              <div className="flex flex-col h-full w-full">
                <Panel
                  heightFull={true}
                  icon={
                    predictionMode === "against" ? (
                      <Swords className="w-4 h-4 text-primary" />
                    ) : (
                      <Shield className="w-4 h-4 text-primary" />
                    )
                  }
                  title={`PICKS ${predictionMode.toUpperCase()} ${
                    selectedBrawler?.name?.toUpperCase() || "..."
                  }`}
                  subtitle={`What ${selectedTeam.name} picks when playing ${predictionMode} ${selectedBrawler?.name || "..."}`}
                  onZoom={() => setZoomPanel("picks")}
                  headerRight={
                    <div className="flex items-center gap-3">
                      <div className="flex rounded-xl p-0.5 border border-primary/20 bg-black/40 shadow-inner w-[200px] h-[36px]">
                        {(["against", "with"] as const).map((mode) => (
                          <button
                            key={mode}
                            onClick={() => setPredictionMode(mode)}
                            className={`text-[9px] font-black rounded-lg transition-all flex-1 uppercase tracking-widest ${
                              predictionMode === mode
                                ? "bg-primary/20 text-white shadow-lg border border-primary/30"
                                : "text-gray-500 hover:text-white"
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>
                    </div>
                  }
                >
                  <div className="flex-1 flex flex-col">
                    {!selectedBrawler ? (
                      <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
                        Select a Target Brawler from the header above
                      </div>
                    ) : (
                      <RankedStatsTable
                        data={stats?.brawlerStats || []}
                        isLoading={isLoading}
                        totalGamesForPickRate={stats?.totalGames}
                        gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                      />
                    )}
                  </div>
                </Panel>
              </div>

              {/* FULL SETS */}
              <div className="flex flex-col h-full w-full">
                <Panel
                  heightFull={true}
                  icon={<Layers className="w-4 h-4 text-primary" />}
                  title="Full Sets"
                  subtitle="Every game: our 3 picks, opponent (by tag) and result"
                  onZoom={() => setZoomPanel("sets")}
                >
                  <div className="flex-1 flex flex-col">
                    <FullSetsTable
                      data={stats?.games || []}
                      isLoading={isLoading}
                      itemsPerPage={15}
                      variant="team"
                    />
                  </div>
                </Panel>
              </div>
            </div>
          )}

          {/* BOTTOM STATS */}
          {selectedTeam && selectedBrawler && stats && (
            <div className="flex flex-col sm:flex-row justify-center gap-4 mt-3 shrink-0">
              <div className="w-full sm:w-[280px] rounded-2xl border border-primary/20 bg-primary/5 backdrop-blur-sm py-2.5 px-4 flex items-center justify-between shadow-inner">
                <div>
                  <div className="text-[9px] text-primary font-black uppercase tracking-widest mb-0.5 opacity-80">
                    Win Rate on {selectedMap ? selectedMap.name : "All Maps"}
                  </div>
                  <div className={`text-2xl font-black drop-shadow-md ${stats.totalGames > 0 ? getWinRateColor(globalWinRate) : "text-gray-500"}`}>
                    {stats.totalGames > 0 ? `${globalWinRate.toFixed(1)}%` : "—"}
                  </div>
                </div>
                <Trophy className="w-6 h-6 text-white opacity-90" />
              </div>

              <div className="w-full sm:w-[280px] rounded-2xl border border-primary/20 bg-primary/5 backdrop-blur-sm py-2.5 px-4 flex items-center justify-between shadow-inner">
                <div>
                  <div className="text-[9px] text-primary font-black uppercase tracking-widest mb-0.5 opacity-80">
                    Games Played
                  </div>
                  <div className="text-2xl font-black text-white drop-shadow-md">
                    {stats.totalGames > 0 ? stats.totalGames.toLocaleString() : "—"}
                  </div>
                </div>
                <Activity className="w-6 h-6 text-white opacity-90" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Map zoom */}
      {isMapMaximized && selectedMap && (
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
            src={selectedMap.imageUrl || `/maps/${selectedMap.id}.png`}
            alt={selectedMap.name}
            className="w-full h-full max-w-6xl object-contain drop-shadow-2xl"
            onError={(e) => {
              (e.target as HTMLImageElement).src = "/maps/default.jpg";
            }}
          />
        </div>
      )}

      {/* Zoom Modal */}
      {zoomPanel && (
        <ZoomModal
          isOpen={!!zoomPanel}
          onClose={() => setZoomPanel(null)}
          title={
            zoomPanel === "picks"
              ? `PICKS ${predictionMode.toUpperCase()} ${
                  selectedBrawler?.name?.toUpperCase() || ""
                }`
              : "Full Sets"
          }
        >
          {zoomPanel === "picks" && (
            <RankedStatsTable
              data={stats?.brawlerStats || []}
              isLoading={isLoading}
              totalGamesForPickRate={stats?.totalGames}
              gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
            />
          )}
          {zoomPanel === "sets" && (
            <FullSetsTable
              data={stats?.games || []}
              isLoading={isLoading}
              itemsPerPage={25}
              variant="team"
            />
          )}
        </ZoomModal>
      )}
    </div>
  );
}

// update v1.1
