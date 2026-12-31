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
  BarChart3,
} from "lucide-react";

import {
  calculateBrawlerStats,
  getAvailableMaps,
  BrawlerStats,
} from "@/lib/analytics/calculations";
import {
  getBrawlerGames,
  getBestBansWithBrawler,
} from "@/lib/analytics/brawlerDeepDive";
import { TeamGameRow } from "@/lib/analytics/teamDeepDive";
import { MatchupStats } from "@/types/brawlers";

import MapSelector from "@/components/analytics/MapSelector";
import RankedStatsTable from "@/components/analytics/RankedStatsTable";
import FullSetsTable from "@/components/analytics/FullSetsTable";
import TimeRangeControl, {
  TimeRangeValue,
} from "@/components/analytics/TimeRangeControl";
import ZoomModal from "@/components/analytics/ZoomModal";
import BrawlerSelector from "@/components/analytics/BrawlerSelector";
import { getAllBrawlers, SimpleBrawler } from "@/lib/brawlers";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";
import type { Map as MapType } from "@/types/brawlers";
import { useTranslation } from "@/lib/i18n";

const REGIONS = ["ALL", "EMEA", "NA", "SA", "APAC"];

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

export default function BrawlersDashboard() {
  const { t } = useTranslation();
  const { hiddenMaps, isInitialized: isFiltersInitialized } = useAnalyticsFilters();
  const [brawlers, setBrawlers] = useState<SimpleBrawler[]>([]);
  const [regionFilter, setRegionFilter] = useState<string>("ALL");
  const [selectedBrawler, setSelectedBrawler] = useState<SimpleBrawler | null>(null);

  const [maps, setMaps] = useState<MapType[]>([]);
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null);

  const [timeRange, setTimeRange] = useState<TimeRangeValue>(DEFAULT_TIME_RANGE);
  const [gameMode, setGameMode] = useState<"game" | "set">("game");

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMapMaximized, setIsMapMaximized] = useState(false);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [brawlerStats, setBrawlerStats] = useState<BrawlerStats | null>(null);
  const [bestBans, setBestBans] = useState<MatchupStats[]>([]);
  const [bestBansLoading, setBestBansLoading] = useState(false);

  const [sets, setSets] = useState<TeamGameRow[]>([]);
  const [setsLoading, setSetsLoading] = useState(false);

  const [zoomPanel, setZoomPanel] = useState<string | null>(null);
  const [withSort, setWithSort] = useState<"pr" | "imp">("pr");
  const [againstSort, setAgainstSort] = useState<"pr" | "imp">("pr");
  const [bansSort, setBansSort] = useState<"pr" | "imp">("pr");

  // Initialization with persistence (auto-resets after inactivity TTL)
  useEffect(() => {
    if (!isFiltersInitialized) return;
    async function init() {
      setIsInitializing(true);
      const allBrawlers = getAllBrawlers();
      const availableMaps = await getAvailableMaps();
      setBrawlers(allBrawlers);
      setMaps(availableMaps);
      const firstVisibleMap =
        availableMaps.find((m) => !hiddenMaps.includes(m.id.toString())) ||
        availableMaps[0] ||
        null;

      const saved = loadDashboardState<{
        brawlerId: number | null;
        mapId: number | "all" | null;
        timeRange: TimeRangeValue;
        gameMode: "game" | "set";
        regionFilter: string;
        withSort: "pr" | "imp";
        againstSort: "pr" | "imp";
        bansSort: "pr" | "imp";
      }>("brawlers");

      if (saved) {
        if (saved.regionFilter) setRegionFilter(saved.regionFilter);
        if (saved.brawlerId) {
          const b = allBrawlers.find(t => t.id === saved.brawlerId);
          setSelectedBrawler(b || allBrawlers[0] || null);
        } else if (allBrawlers.length > 0) {
          setSelectedBrawler(allBrawlers[0]);
        }

        if (saved.mapId === "all" || saved.mapId === null) {
          setSelectedMap(null);
        } else if (saved.mapId) {
          const map = availableMaps.find(m => m.id === saved.mapId);
          setSelectedMap(map || firstVisibleMap);
        } else {
          setSelectedMap(firstVisibleMap);
        }

        if (saved.timeRange) setTimeRange(saved.timeRange);
        if (saved.gameMode === "game" || saved.gameMode === "set") setGameMode(saved.gameMode);
        if (saved.withSort === "pr" || saved.withSort === "imp") setWithSort(saved.withSort);
        if (saved.againstSort === "pr" || saved.againstSort === "imp") setAgainstSort(saved.againstSort);
        if (saved.bansSort === "pr" || saved.bansSort === "imp") setBansSort(saved.bansSort);
      } else {
        if (allBrawlers.length > 0) setSelectedBrawler(allBrawlers[0]);
        setSelectedMap(firstVisibleMap);
      }

      setIsInitializing(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFiltersInitialized]);

  // Persist selections with inactivity TTL
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("brawlers", {
      brawlerId: selectedBrawler?.id ?? null,
      mapId: selectedMap ? selectedMap.id : "all",
      timeRange,
      gameMode,
      regionFilter,
      withSort,
      againstSort,
      bansSort,
    });
  }, [
    isInitializing,
    selectedBrawler,
    selectedMap,
    timeRange,
    gameMode,
    regionFilter,
    withSort,
    againstSort,
    bansSort,
  ]);

  const runAnalysis = useCallback(async () => {
    if (!selectedBrawler) return;

    const commonParams = {
      brawlerId: selectedBrawler.id,
      mapName: selectedMap?.name || "all",
      days: daysFromRange(timeRange),
      startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
      endDate:
        timeRange.mode === "custom"
          ? timeRange.endDate || undefined
          : undefined,
      region: regionFilter,
      decisiveOnly: gameMode === "set",
    };

    setIsLoading(true);
    setSetsLoading(true);
    setBestBansLoading(true);

    try {
      const [stats, games, bans] = await Promise.all([
        calculateBrawlerStats({
          brawlerIds: [selectedBrawler.id],
          brawlerNames: [selectedBrawler.name],
          mapName: commonParams.mapName,
          days: commonParams.days,
          startDate: commonParams.startDate,
          endDate: commonParams.endDate,
          region: commonParams.region,
          decisiveOnly: commonParams.decisiveOnly,
        }),
        getBrawlerGames({
          ...commonParams,
          decisiveOnly: true, // Always sets for the Full Sets table
        }),
        getBestBansWithBrawler({
          ...commonParams,
        }),
      ]);

      setBrawlerStats(stats);
      setSets(games);
      setBestBans(bans);
    } catch (error) {
      console.error("Brawler analysis error:", error);
      setBrawlerStats(null);
      setSets([]);
      setBestBans([]);
    } finally {
      setIsLoading(false);
      setSetsLoading(false);
      setBestBansLoading(false);
    }
  }, [selectedBrawler, selectedMap, timeRange, gameMode, regionFilter]);

  useEffect(() => {
    if (!isInitializing && selectedBrawler) runAnalysis();
  }, [isInitializing, runAnalysis]);

  const sortMatchups = useCallback((list: MatchupStats[], mode: "pr" | "imp") => {
    return [...list]
      .sort((a, b) => {
        if (mode === "imp") {
          const impA = a.winRate * Math.pow(a.games, 0.7);
          const impB = b.winRate * Math.pow(b.games, 0.7);
          if (impB !== impA) return impB - impA;
        }
        if (b.games !== a.games) return b.games - a.games;
        return b.winRate - a.winRate;
      })
      .slice(0, 30);
  }, []);

  const withTop30 = useMemo(
    () => sortMatchups(brawlerStats?.with || [], withSort),
    [brawlerStats?.with, withSort, sortMatchups]
  );
  const againstTop30 = useMemo(
    () => sortMatchups(brawlerStats?.against || [], againstSort),
    [brawlerStats?.against, againstSort, sortMatchups]
  );
  const bestBansTop30 = useMemo(
    () => sortMatchups(bestBans, bansSort),
    [bestBans, bansSort, sortMatchups]
  );

  if (isInitializing) {
    return (
      <div className="flex items-center justify-center h-[500px]">
        <div className="text-gray-400">{t("brawlers.loading")}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 flex flex-col">
      {/* Header aligned like Teams Dashboard */}
      <div className="mt-0 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
            <span className="text-primary">{t("brawlers.title")}</span> {t("brawlers.titleSuffix")}
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            {t("brawlers.subtitle")}
          </p>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-4 w-full flex-1 min-h-0">
        {/* ============ SIDEBAR (Filters -> Region -> Brawler) ============ */}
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
                {/* DATE & MODE — combined */}
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {t("brawlers.dateRangeMode")}
                  </label>
                  <TimeRangeControl value={timeRange} onChange={setTimeRange} />
                  <div className="flex rounded-xl p-1 border border-white/10 shadow-inner mt-2 w-fit bg-black/40">
                    {(["game", "set"] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setGameMode(mode)}
                        className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all ${
                          gameMode === mode
                            ? "bg-[var(--filter-active-bg,rgba(255,255,255,0.1))] text-[var(--filter-active-text,white)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border,rgba(255,255,255,0.2))]"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        {mode === "game" ? t("common.gameMode") : `${t("common.setMode")} ★`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* MAP SELECTOR + PREVIEW */}
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {t("brawlers.selectMap")}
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
                        (e.target as HTMLImageElement).src = "/maps/all.png";
                      }}
                    />
                    <button
                      className="absolute top-3 right-3 z-30 p-2 backdrop-blur-md border border-white/20 rounded-xl text-white opacity-0 group-hover:opacity-100 transition-all hover:border-primary shadow-xl"
                      onClick={() => setIsMapMaximized(true)}
                      title={t("brawlers.expandMap")}
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-3 left-3 right-3 backdrop-blur-md border border-white/10 p-3 rounded-xl bg-black/40 flex items-center justify-between">
                      <div>
                        <div className="text-[9px] text-primary font-black uppercase tracking-widest">
                          {selectedMap ? selectedMap.mode : t("common.allModes")}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* REGION */}
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {t("brawlers.selectRegion")}
                  </label>
                  <div className="flex rounded-xl p-1 border border-white/10 shadow-inner flex-nowrap justify-between gap-0.5 bg-black/40">
                    {REGIONS.map((r) => (
                      <button
                        key={r}
                        onClick={() => setRegionFilter(r)}
                        className={`px-1.5 py-1 text-[9px] font-black rounded-lg transition-all flex-1 ${
                          regionFilter === r
                            ? "bg-[var(--filter-active-bg,rgba(255,255,255,0.1))] text-[var(--filter-active-text,white)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border,rgba(255,255,255,0.2))]"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                {/* BRAWLER SELECTOR */}
                <div>
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {t("brawlers.selectBrawler")}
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

              </div>
            )}
          </div>
        </div>

        {/* ============ MAIN CONTENT (With -> Against -> Best Bans -> Full Games) ============ */}
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
            {/* WITH */}
            <div className="w-full flex flex-col">
              <Panel
                icon={<Shield className="w-4 h-4 text-primary" />}
                title={t("brawlers.bestWith", { name: selectedBrawler?.name?.toUpperCase() || "..." })}
                subtitle=""
                headerRight={
                  <SortButtons value={withSort} onChange={setWithSort} />
                }
                heightFull={true}
              >
                <div className="flex-1 flex flex-col min-h-0">
                    <RankedStatsTable
                    data={withTop30}
                    isLoading={isLoading}
                    totalGamesForPickRate={brawlerStats?.overall.totalGames}
                    gamesLabel="SETS"
                    />
                </div>
              </Panel>
            </div>

            {/* AGAINST */}
            <div className="w-full flex flex-col">
              <Panel
                icon={<Swords className="w-4 h-4 text-primary" />}
                title={t("brawlers.bestAgainst", { name: selectedBrawler?.name?.toUpperCase() || "..." })}
                subtitle=""
                headerRight={
                  <SortButtons value={againstSort} onChange={setAgainstSort} />
                }
                heightFull={true}
              >
                <div className="flex-1 flex flex-col min-h-0">
                    <RankedStatsTable
                    data={againstTop30}
                    isLoading={isLoading}
                    totalGamesForPickRate={brawlerStats?.overall.totalGames}
                    gamesLabel="SETS"
                    />
                </div>
              </Panel>
            </div>

            {/* BEST BANS WITH */}
            <div className="w-full flex flex-col">
              <Panel
                icon={<Users className="w-4 h-4 text-primary" />}
                title={t("brawlers.bestBansWith", { name: selectedBrawler?.name?.toUpperCase() || "..." })}
                subtitle=""
                headerRight={
                  <SortButtons value={bansSort} onChange={setBansSort} />
                }
                heightFull={true}
              >
                <div className="flex-1 flex flex-col min-h-0">
                    <RankedStatsTable
                    data={bestBansTop30}
                    isLoading={bestBansLoading}
                    gamesLabel="SETS"
                    />
                </div>
              </Panel>
            </div>

            {/* FULL GAMES */}
            <div className="w-full flex flex-col">
              <Panel
                icon={<Layers className="w-4 h-4 text-primary" />}
                title={t("brawlers.fullGames")}
                subtitle=""
                onZoom={() => setZoomPanel("sets")}
                heightFull={true}
              >
                <div className="flex-1 flex flex-col min-h-0">
                    <FullSetsTable data={sets} isLoading={setsLoading} variant="brawler" />
                </div>
              </Panel>
            </div>
          </div>

          {/* BOTTOM STATS (Centrado debajo, a la misma altura alineado) */}
          <div className="flex flex-col sm:flex-row justify-center gap-6">
            <div className="w-full sm:w-[350px] rounded-xl border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl p-4 flex items-center justify-between shadow-xl">
              <div>
                <div className="text-[10px] text-primary font-black uppercase tracking-widest mb-1 opacity-80">
                  {t("brawlers.winRateOn", { map: selectedMap ? selectedMap.name : t("common.allMaps") })}
                </div>
                <div className="text-3xl font-black text-yellow-400 drop-shadow-md">
                  {brawlerStats ? `${brawlerStats.overall.winRate.toFixed(1)}%` : "—"}
                </div>
              </div>
              <Trophy className="w-8 h-8 text-white opacity-90" />
            </div>

            <div className="w-full sm:w-[350px] rounded-xl border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl p-4 flex items-center justify-between shadow-xl">
              <div>
                <div className="text-[10px] text-primary font-black uppercase tracking-widest mb-1 opacity-80">
                  {t("brawlers.gamesPlayed")}
                </div>
                <div className="text-3xl font-black text-white drop-shadow-md">
                  {brawlerStats ? brawlerStats.overall.totalGames.toLocaleString() : "—"}
                </div>
              </div>
              <Activity className="w-8 h-8 text-white opacity-90" />
            </div>
          </div>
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

      {/* Zoom modals */}
      <ZoomModal
        isOpen={zoomPanel === "with"}
        onClose={() => setZoomPanel(null)}
        title={`Best Brawlers With ${selectedBrawler?.name}`}
      >
        <RankedStatsTable
          data={withTop30}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          gamesLabel="SETS"
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "against"}
        onClose={() => setZoomPanel(null)}
        title={`Best Brawlers Against ${selectedBrawler?.name}`}
      >
        <RankedStatsTable
          data={againstTop30}
          itemsPerPage={30}
          totalGamesForPickRate={brawlerStats?.overall.totalGames}
          gamesLabel="SETS"
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "bans"}
        onClose={() => setZoomPanel(null)}
        title={`Best Bans With ${selectedBrawler?.name}`}
      >
        <RankedStatsTable
          data={bestBansTop30}
          itemsPerPage={30}
          gamesLabel="SETS"
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "sets"}
        onClose={() => setZoomPanel(null)}
        title="Full Games"
      >
        <FullSetsTable data={sets} itemsPerPage={30} variant="brawler" isZoomed={true} />
      </ZoomModal>
    </div>
  );
}

function SortButtons({
  value,
  onChange,
}: {
  value: "pr" | "imp";
  onChange: (next: "pr" | "imp") => void;
}) {
  return (
    <div className="flex items-center gap-1 flex-shrink-0">
      <button
        onClick={() => onChange("pr")}
        className={`px-2 py-1 text-[10px] rounded transition-all ${
          value === "pr"
            ? "bg-primary/30 text-primary font-bold"
            : "bg-gray-800/50 text-gray-400 hover:text-white"
        }`}
        title="Sort by Pick Rate"
      >
        PR
      </button>
      <button
        onClick={() => onChange("imp")}
        className={`px-2 py-1 text-[10px] rounded transition-all ${
          value === "imp"
            ? "bg-primary/30 text-primary font-bold"
            : "bg-gray-800/50 text-gray-400 hover:text-white"
        }`}
        title="Sort by Impact (WR × Games^0.7)"
      >
        IMP
      </button>
    </div>
  );
}

/* Panel reusable */
function Panel({
  icon,
  title,
  subtitle,
  onZoom,
  headerRight,
  children,
  heightFull = false,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onZoom?: () => void;
  headerRight?: ReactNode;
  children: ReactNode;
  heightFull?: boolean;
}) {
  return (
    <div className={`rounded-xl border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl flex flex-col shadow-xl ${heightFull ? 'h-full' : ''}`}>
      <div className="h-[52px] min-h-[52px] px-3 border-b border-white/10 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {icon}
          <div className="min-w-0 flex-1">
            <h3 className="font-black text-white text-[11px] uppercase tracking-wider leading-tight truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[10px] text-gray-500 leading-tight truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {headerRight}
        {onZoom && (
          <button
            onClick={onZoom}
            className="p-1 hover:bg-gray-700/50 rounded-lg flex-shrink-0 transition-colors"
            title="Zoom"
          >
            <ZoomIn className="w-4 h-4 text-gray-400 hover:text-white" />
          </button>
        )}
      </div>
      <div className={`p-3 ${heightFull ? 'flex-1 min-h-0' : ''}`}>{children}</div>
    </div>
  );
}

// update v1.1
