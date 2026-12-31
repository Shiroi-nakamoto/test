"use client";

import { useState, useEffect, useCallback } from "react";
import { Shield, Users, Activity, Calendar, ChevronLeft, ChevronRight, Ban } from "lucide-react";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import { getMapBrawlerAnalytics, getMapBrawlerPairs, getMapBrawlerBans, MapBrawlerPairStats, MapBrawlerBanStats } from "@/lib/analytics/mapAnalytics";
import { Map as MapType, MapBrawlerStats } from "@/types/brawlers";
import RankedStatsTable from "@/components/analytics/RankedStatsTable";
import MapSelector from "@/components/analytics/MapSelector";
import ZoomModal from "@/components/analytics/ZoomModal";
import BrawlerSelector, { SimpleBrawler } from "@/components/analytics/BrawlerSelector";
import { getAllBrawlers } from "@/lib/brawlers";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";
import { useTranslation } from "@/lib/i18n";

const REGIONS = ["ALL", "EMEA", "NA", "SA", "APAC"];
const TIME_OPTIONS = [
  { label: "7D", value: "7" },
  { label: "30D", value: "30" },
  { label: "ALL", value: "0" },
];

function Panel({
  title,
  subtitle,
  icon,
  children,
  headerAction,
  onZoom,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  headerAction?: React.ReactNode;
  onZoom: () => void;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0c1017]/70 backdrop-blur-xl flex flex-col h-full shadow-xl">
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
        <div className="flex items-center gap-2 flex-shrink-0">
          {headerAction}
          <button
            onClick={onZoom}
            className="p-1.5 hover:bg-gray-700/50 rounded-lg flex-shrink-0 text-gray-400 hover:text-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
          </button>
        </div>
      </div>
      <div className="p-3 flex-1 flex flex-col">{children}</div>
    </div>
  );
}

export default function MapsPage() {
  const { t } = useTranslation();
  const { hiddenMaps, isInitialized: isFiltersInitialized } = useAnalyticsFilters();
  const [maps, setMaps] = useState<MapType[]>([]);
  const [allBrawlers, setAllBrawlers] = useState<SimpleBrawler[]>([]);
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null);
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [timePeriod, setTimePeriod] = useState("30");
  const [showCustomDate, setShowCustomDate] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [gameMode, setGameMode] = useState<"game" | "set">("game");
  const [excludedBrawlers, setExcludedBrawlers] = useState<SimpleBrawler[]>([]);
  
  const [mapStats, setMapStats] = useState<MapBrawlerStats[]>([]);
  const [bestPairs, setBestPairs] = useState<MapBrawlerPairStats[]>([]);
  const [mapBans, setMapBans] = useState<MapBrawlerBanStats[]>([]);
  const [secondaryView, setSecondaryView] = useState<"pairs" | "bans">("pairs");
  
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [zoomPanel, setZoomPanel] = useState<"mostPicked" | "bestPairs" | "mostBanned" | null>(null);

  const [isInitializing, setIsInitializing] = useState(true);

  // Pagination for Most Picked
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPageTotal = 30; // 15 per column

  // Load static data & persisted state (auto-resets after inactivity TTL)
  useEffect(() => {
    if (!isFiltersInitialized) return;
    async function init() {
      const brawlers = await getAllBrawlers();
      const mappedBrawlers = brawlers.map(b => ({ id: b.id, name: b.name }));
      setAllBrawlers(mappedBrawlers);

      const availableMaps = await getAvailableMaps();
      setMaps(availableMaps);
      const firstVisibleMap =
        availableMaps.find((m) => !hiddenMaps.includes(m.id.toString())) ||
        availableMaps[0] ||
        null;

      const saved = loadDashboardState<{
        selectedMapId: number | "all" | null;
        regionFilter: string;
        timePeriod: string;
        showCustomDate: boolean;
        startDate: string;
        endDate: string;
        gameMode: "game" | "set";
        excludedBrawlerIds: number[];
      }>("maps");

      if (saved) {
        if (saved.selectedMapId === "all" || saved.selectedMapId === null) {
          setSelectedMap(null);
        } else if (saved.selectedMapId && availableMaps.length > 0) {
          const found = availableMaps.find(m => m.id === saved.selectedMapId);
          setSelectedMap(found || firstVisibleMap);
        } else {
          setSelectedMap(firstVisibleMap);
        }
        if (saved.regionFilter) setRegionFilter(saved.regionFilter);
        if (saved.timePeriod) setTimePeriod(saved.timePeriod);
        if (typeof saved.showCustomDate === "boolean") setShowCustomDate(saved.showCustomDate);
        if (saved.startDate) setStartDate(saved.startDate);
        if (saved.endDate) setEndDate(saved.endDate);
        if (saved.gameMode === "game" || saved.gameMode === "set") setGameMode(saved.gameMode);
        if (Array.isArray(saved.excludedBrawlerIds)) {
          setExcludedBrawlers(
            saved.excludedBrawlerIds
              .map(id => mappedBrawlers.find(b => b.id === id))
              .filter((b): b is SimpleBrawler => !!b)
          );
        }
      } else {
        setSelectedMap(firstVisibleMap);
      }

      setIsInitializing(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFiltersInitialized]);

  // Save to centralized dashboard state (with inactivity TTL)
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("maps", {
      selectedMapId: selectedMap ? selectedMap.id : "all",
      regionFilter,
      timePeriod,
      showCustomDate,
      startDate,
      endDate,
      gameMode,
      excludedBrawlerIds: excludedBrawlers.map(b => b.id),
    });
  }, [
    isInitializing,
    selectedMap,
    regionFilter,
    timePeriod,
    showCustomDate,
    startDate,
    endDate,
    gameMode,
    excludedBrawlers,
  ]);

  const runAnalysis = useCallback(async () => {
    if (isInitializing) return;
    setIsLoadingStats(true);
    try {
      const params = {
        mapName: selectedMap?.name || "all",
        region: regionFilter,
        days: showCustomDate ? 0 : parseInt(timePeriod, 10),
        startDate: showCustomDate ? startDate : undefined,
        endDate: showCustomDate ? endDate : undefined,
        decisiveOnly: gameMode === "set",
        excludedBrawlers: excludedBrawlers.map(b => b.id),
      };

      const [stats, pairs, bans] = await Promise.all([
        getMapBrawlerAnalytics(params),
        getMapBrawlerPairs(params, 36),
        getMapBrawlerBans(params, 30),
      ]);
      setMapStats(stats);
      setBestPairs(pairs);
      setMapBans(bans);
      setCurrentPage(1); // Reset pagination on new data
    } catch (error) {
      console.error("Error loading map analytics:", error);
    } finally {
      setIsLoadingStats(false);
    }
  }, [selectedMap, regionFilter, timePeriod, startDate, endDate, showCustomDate, gameMode, excludedBrawlers, isInitializing]);

  useEffect(() => {
    if (!isInitializing) runAnalysis();
  }, [runAnalysis, isInitializing]);

  const totalMatches = mapStats.length > 0 ? (mapStats[0].totalMapMatches + mapStats[0].totalMapBanMatches) : 0;
  
  // Transform best pairs to MatchupStats format
  const pairsAsMatchup = bestPairs.map((p) => ({
    brawlerId: p.brawler1_id,
    brawlerName: `${p.brawler1_name} + ${p.brawler2_name}`,
    brawlerIds: [p.brawler1_id, p.brawler2_id],
    brawlerNames: [p.brawler1_name, p.brawler2_name],
    games: p.games,
    wins: p.wins,
    losses: p.games - p.wins,
    winRate: p.winRate,
    trend: "stable" as const,
    change: 0,
  }));

  // Transform map bans to MatchupStats format
  const bansAsMatchup = mapBans.map((b) => ({
    brawlerId: b.brawlerId,
    brawlerName: b.brawlerName,
    games: b.bans,
    wins: b.wins,
    losses: b.bans - b.wins,
    winRate: b.winRate,
    trend: "stable" as const,
    change: 0,
  }));

  const mapStatsAsMatchup = mapStats.map((s) => ({
    brawlerId: s.brawlerId,
    brawlerName: s.brawlerName,
    games: s.games,
    wins: s.wins,
    losses: s.losses,
    winRate: s.winRate,
    trend: "stable" as const,
    change: 0,
  }));

  const totalPages = Math.max(1, Math.ceil(mapStatsAsMatchup.length / itemsPerPageTotal));
  const startIndex = (currentPage - 1) * itemsPerPageTotal;
  const currentItems = mapStatsAsMatchup.slice(startIndex, startIndex + itemsPerPageTotal);

  const col1Stats = currentItems.slice(0, 15);
  const col2Stats = currentItems.slice(15, 30);

  return (
    <div className="flex flex-col xl:grid xl:grid-cols-[16rem_1fr] gap-4 w-full">
      {/* ============ SIDEBAR ============ */}
      <div className="transition-all duration-300 flex flex-col gap-4 w-full">
        {/* Filtros */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl flex flex-col w-full p-4 gap-4 h-full shadow-xl">
          <div className="text-center font-black text-white uppercase tracking-widest text-lg border-b border-white/10 pb-2">
            {t("common.filters")}
          </div>

          <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40">
            {(["game", "set"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setGameMode(mode)}
                className={`flex-1 py-1.5 text-[10px] font-black rounded-lg transition-all uppercase ${
                  gameMode === mode ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]" : "text-gray-500 hover:text-white"
                }`}
              >
                {mode === "game" ? t("common.gameMode") : `${t("common.setMode")} ★`}
              </button>
            ))}
          </div>

          <div className="text-center font-black text-gray-400 uppercase tracking-widest text-[10px] border-b border-white/10 pb-2 pt-2">
            {t("common.selectMap")}
          </div>
          <MapSelector
            maps={maps}
            selectedMap={selectedMap}
            onSelectMap={(map: MapType | null) => setSelectedMap(map)}
            variant="compact"
          />

          <div className="mt-2 relative aspect-[3/4] w-full rounded-xl overflow-hidden border border-white/10 bg-black/40 shadow-inner group">
            <img
              src={
                selectedMap && selectedMap.name.toLowerCase().trim() !== "all"
                  ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
                  : "/maps/all.png"
              }
              alt={selectedMap ? selectedMap.name : "All Maps"}
              className="w-full h-full object-cover opacity-80 group-hover:scale-110 transition-transform duration-700"
              onError={(e) => {
                (e.target as HTMLImageElement).src = "/maps/all.png";
              }}
            />
          </div>

          <div className="text-center font-black text-red-500/80 uppercase tracking-widest text-[10px] border-b border-white/10 pb-2 pt-2">
            {t("maps.excludeBrawlers")}
          </div>
          <BrawlerSelector
            brawlers={allBrawlers}
            selectedBrawlers={excludedBrawlers}
            onSelectBrawlers={setExcludedBrawlers}
            multiple={true}
            max={10}
          />

          <div className="flex items-center justify-between mt-2 pt-4 border-t border-white/10">
            <span className="text-[10px] text-gray-400 uppercase font-black tracking-widest">
              {gameMode === "set" ? t("maps.totalSets") : t("maps.totalGames")}
            </span>
            <span className="text-lg font-black text-primary">
              {totalMatches.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* ============ CONTENIDO ============ */}
      <div className="min-w-0 flex flex-col gap-4 xl:h-full">
        {/* Header Region Analysis */}
        <div className="border border-white/10 rounded-xl backdrop-blur-xl overflow-hidden mb-2 flex-shrink-0 shadow-xl relative bg-[#0c1017]/70 p-4 flex flex-col xl:flex-row items-center gap-4 justify-between">
          <div className="flex items-center gap-4 text-center xl:text-left">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30 hidden sm:flex">
               <Activity className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-white tracking-tighter uppercase leading-tight">
                {selectedMap?.name || t("maps.globalMeta")}
              </h2>
              <div className="text-[10px] text-gray-400 mt-0.5 flex items-center justify-center xl:justify-start gap-2">
                 <span className="flex items-center gap-1 uppercase tracking-tight font-black text-primary/80">
                    {t("maps.matchesAnalyzed", { count: totalMatches.toLocaleString() })}
                 </span>
              </div>
            </div>
          </div>
          
          {/* Header Filters: Region & Date */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
             <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40">
               {REGIONS.map((r) => (
                 <button
                   key={r}
                   onClick={() => setRegionFilter(r)}
                   className={`px-3 py-1.5 text-[10px] font-black rounded-lg transition-all ${
                     regionFilter === r ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]" : "text-gray-400 hover:text-white"
                   }`}
                 >
                   {r}
                 </button>
               ))}
             </div>

             <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40">
               {TIME_OPTIONS.map((opt) => (
                 <button
                   key={opt.value}
                   onClick={() => {
                     setTimePeriod(opt.value);
                     setShowCustomDate(false);
                   }}
                   className={`px-3 py-1.5 text-[10px] font-black rounded-lg transition-all uppercase ${
                     timePeriod === opt.value && !showCustomDate
                       ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                       : "text-gray-400 hover:text-white"
                   }`}
                 >
                   {opt.label}
                 </button>
               ))}
               <button
                 onClick={() => setShowCustomDate(!showCustomDate)}
                 className={`px-3 py-1.5 rounded-lg transition-all flex items-center justify-center ${
                   showCustomDate ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]" : "text-gray-400 hover:text-white"
                 }`}
               >
                 <Calendar className="w-3.5 h-3.5" />
               </button>
             </div>
             
             {showCustomDate && (
               <div className="flex items-center gap-2 bg-black/50 p-2 rounded-xl justify-between border border-white/10 shadow-inner">
                 <input
                   type="date"
                   value={startDate}
                   onChange={(e) => setStartDate(e.target.value)}
                   className="text-[10px] font-mono bg-transparent text-white focus:outline-none [color-scheme:dark] w-24"
                 />
                 <span className="text-primary font-black text-[10px] opacity-50">TO</span>
                 <input
                   type="date"
                   value={endDate}
                   onChange={(e) => setEndDate(e.target.value)}
                   className="text-[10px] font-mono bg-transparent text-white focus:outline-none [color-scheme:dark] w-24"
                 />
               </div>
             )}
          </div>
        </div>

        {/* Paneles Principales: MOST PICKED (2 cols) - MOST BANNED - PAIRS */}
        <div className="flex-1 min-w-0 grid grid-cols-1 xl:grid-cols-[1.9fr_1fr_1fr] gap-3.5 items-stretch">
          {/* 1. MOST PICKED (2 Columns 1-15 y 16-30) */}
          <div className="flex flex-col gap-4 w-full h-full min-w-0">
            <Panel
              icon={<Shield className="w-4 h-4 text-primary" />}
              title={t("maps.mostPickedAt", {
                map: selectedMap?.name || t("common.allMaps"),
                region: regionFilter === "ALL" ? t("common.allRegions") : regionFilter,
              })}
              subtitle={t("maps.topPlayedPage", { page: currentPage, total: totalPages })}
              onZoom={() => setZoomPanel("mostPicked")}
            >
              <div className="flex-1 flex flex-col justify-between">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <RankedStatsTable
                    data={col1Stats}
                    isLoading={isLoadingStats}
                    totalGamesForPickRate={totalMatches}
                    gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                    itemsPerPage={15}
                    startIndexOffset={startIndex}
                    hidePagination={true}
                  />
                  <RankedStatsTable
                    data={col2Stats}
                    isLoading={isLoadingStats}
                    totalGamesForPickRate={totalMatches}
                    gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                    itemsPerPage={15}
                    startIndexOffset={startIndex + 15}
                    hidePagination={true}
                  />
                </div>
                
                {/* Custom Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between pt-3 mt-auto border-t border-gray-700/30">
                    <div className="text-[10px] text-gray-500 font-mono">
                      {startIndex + 1}-{Math.min(startIndex + itemsPerPageTotal, mapStatsAsMatchup.length)} / {mapStatsAsMatchup.length}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="p-1.5 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4 text-gray-400" />
                      </button>
                      <span className="text-[11px] font-black text-white px-1">
                        {currentPage} / {totalPages}
                      </span>
                      <button
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="p-1.5 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-colors"
                      >
                        <ChevronRight className="w-4 h-4 text-gray-400" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </Panel>
          </div>

          {/* 2. MOST BANNED (En el medio) */}
          <div className="flex flex-col gap-4 w-full h-full min-w-0">
            <Panel
              icon={<Ban className="w-4 h-4 text-red-400" />}
              title={t("maps.mostBanned")}
              subtitle={t("maps.topBansOn", { map: selectedMap?.name || t("common.map") })}
              onZoom={() => setZoomPanel("mostBanned")}
            >
              <RankedStatsTable
                data={bansAsMatchup}
                isLoading={isLoadingStats}
                isBans={true}
                itemsPerPage={15}
                emptyLabel={t("maps.noBansRecorded")}
              />
            </Panel>
          </div>

          {/* 3. BEST PAIRS (A la derecha) */}
          <div className="flex flex-col gap-4 w-full h-full min-w-0">
            <Panel
              icon={<Users className="w-4 h-4 text-primary" />}
              title={t("maps.bestPairs")}
              subtitle={t("maps.bestPairsDesc")}
              onZoom={() => setZoomPanel("bestPairs")}
            >
              <RankedStatsTable
                data={pairsAsMatchup}
                isLoading={isLoadingStats}
                isPairs={true}
                gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
                itemsPerPage={15}
                emptyLabel={t("maps.noPairsRecorded")}
              />
            </Panel>
          </div>
        </div>
      </div>

      {/* Modals */}
      <ZoomModal
        isOpen={zoomPanel === "mostPicked"}
        onClose={() => setZoomPanel(null)}
        title={t("maps.mostPickedBrawlers")}
      >
        <RankedStatsTable
          data={mapStatsAsMatchup}
          itemsPerPage={36}
          totalGamesForPickRate={totalMatches}
          gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "mostBanned"}
        onClose={() => setZoomPanel(null)}
        title={t("maps.mostBannedOn", { map: selectedMap?.name || t("common.map") })}
      >
        <RankedStatsTable
          data={bansAsMatchup}
          itemsPerPage={30}
          isBans={true}
        />
      </ZoomModal>
      <ZoomModal
        isOpen={zoomPanel === "bestPairs"}
        onClose={() => setZoomPanel(null)}
        title={t("maps.bestPairs")}
      >
        <RankedStatsTable
          data={pairsAsMatchup}
          itemsPerPage={30}
          isPairs={true}
          gamesLabel={gameMode === "set" ? "SETS" : "GAMES"}
        />
      </ZoomModal>
    </div>
  );
}

// update v1.1
