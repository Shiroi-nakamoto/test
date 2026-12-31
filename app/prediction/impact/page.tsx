"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  MapPin,
  Users,
  Loader2,
  ChevronDown,
  Search,
  Check,
  X as XIcon,
  SlidersHorizontal,
  Flame,
  Shield,
  Swords,
  Ban,
  Layers,
} from "lucide-react";

import { Team, getAllTeams, REGIONS } from "@/lib/teams";
import type { Map as MapType } from "@/types/brawlers";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";
import TeamSelector from "@/components/analytics/TeamSelector";
import TimeRangeControl, { TimeRangeValue } from "@/components/analytics/TimeRangeControl";
import { useTranslation } from "@/lib/i18n";
import {
  SERIES_MAP_WEIGHTS,
  calculateSeriesImpact,
  fetchSeriesBrawlerDetail,
  SeriesImpactBrawler,
  SeriesImpactResult,
  SeriesBrawlerDetail,
  SeriesActionBadge,
} from "@/lib/analytics/seriesImpact";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";

function getModeIconUrl(mode?: string): string | null {
  if (!mode) return null;
  const m = mode.toLowerCase().replace(/[^a-z]/g, "");
  const map: Record<string, string> = {
    brawlball: "https://cdn.brawlify.com/game-modes/regular/48000005.png",
    gemgrab: "https://cdn.brawlify.com/game-modes/regular/48000000.png",
    bounty: "https://cdn.brawlify.com/game-modes/regular/48000003.png",
    heist: "https://cdn.brawlify.com/game-modes/regular/48000002.png",
    hotzone: "https://cdn.brawlify.com/game-modes/regular/48000017.png",
    knockout: "https://cdn.brawlify.com/game-modes/regular/48000020.png",
  };
  return map[m] || null;
}

function BrawlerImage({
  id,
  name,
  className = "",
}: {
  id: number;
  name: string;
  className?: string;
}) {
  return (
    <img
      src={`/brawlers/${id}.png`}
      alt={name}
      className={`object-contain ${className}`}
      onError={(e) => {
        e.currentTarget.src = "/brawlers/default.png";
      }}
    />
  );
}

function getWinRateColor(wr: number) {
  if (wr >= 60) return "text-green-400";
  if (wr >= 50) return "text-yellow-400";
  if (wr >= 40) return "text-orange-400";
  return "text-red-400";
}

/**
 * Compact map slot picker (M1..M5) with unified subtle border style
 */
function MapSlotPicker({
  mapNumber,
  weight,
  maps,
  selectedMap,
  onSelectMap,
}: {
  mapNumber: number;
  weight: number;
  maps: MapType[];
  selectedMap: MapType | null;
  onSelectMap: (map: MapType | null) => void;
}) {
  const { L } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const portalRootRef = useRef<HTMLDivElement | null>(null);
  const [dropdownStyle, setDropdownStyle] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  useEffect(() => {
    const el = document.createElement("div");
    portalRootRef.current = el;
    document.body.appendChild(el);
    return () => {
      if (el.parentNode) el.parentNode.removeChild(el);
      portalRootRef.current = null;
    };
  }, []);

  const openDropdown = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setDropdownStyle({
        top: rect.bottom + window.scrollY,
        left: rect.left + window.scrollX,
        width: Math.max(rect.width, 260),
      });
      setIsOpen(true);
    }
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        portalRootRef.current &&
        !portalRootRef.current.contains(target)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    }
    if (isOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return maps;
    const q = searchTerm.toLowerCase();
    return maps.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.mode && m.mode.toLowerCase().includes(q))
    );
  }, [maps, searchTerm]);

  const modeIcon = getModeIconUrl(selectedMap?.mode);

  return (
    <div className="relative w-full">
      <div className="flex items-center gap-1.5">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
          className="flex-1 min-w-0 flex items-center justify-between h-10 px-2.5 rounded-xl bg-black/40 border border-white/10 hover:border-white/20 text-left transition-all"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                selectedMap
                  ? "bg-primary text-[var(--color-on-primary)]"
                  : "bg-white/10 text-gray-400"
              }`}
            >
              M{mapNumber}
            </span>
            {selectedMap ? (
              <>
                {modeIcon ? (
                  <img
                    src={modeIcon}
                    alt={selectedMap.mode || ""}
                    className="w-4 h-4 object-contain shrink-0"
                  />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate leading-tight">
                    {selectedMap.name}
                  </div>
                  <div className="text-[9px] text-gray-400 font-bold uppercase tracking-wider truncate leading-tight">
                    {selectedMap.mode || ""}
                  </div>
                </div>
              </>
            ) : (
              <span className="text-[11px] font-bold text-gray-500 truncate">
                {L(`Select Map ${mapNumber}...`, `Map ${mapNumber} を選択...`)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-1">
            <span className="text-[9px] font-mono font-bold text-gray-500 bg-white/5 px-1.5 py-0.5 rounded">
              ×{weight.toFixed(2)}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-gray-400 transition-transform ${
                isOpen ? "rotate-180" : ""
              }`}
            />
          </div>
        </button>

        {selectedMap && (
          <button
            type="button"
            onClick={() => onSelectMap(null)}
            className="h-10 w-8 rounded-xl bg-black/40 border border-white/10 hover:border-red-500/40 hover:text-red-400 text-gray-500 flex items-center justify-center transition-all shrink-0"
            title={L("Clear map", "マップをクリア")}
          >
            <XIcon className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen &&
        portalRootRef.current &&
        dropdownStyle &&
        createPortal(
          <div
            style={{
              position: "absolute",
              top: dropdownStyle.top,
              left: dropdownStyle.left,
              width: dropdownStyle.width,
              zIndex: 2147483647,
            }}
          >
            <div className="mt-1.5 rounded-xl bg-[#0d1117] border border-white/15 shadow-2xl overflow-hidden">
              <div className="p-2 border-b border-white/10 bg-gray-900 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-gray-400 ml-1 shrink-0" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={L("Search map or mode...", "マップ・モードで検索...")}
                  className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
                  autoFocus
                />
              </div>
              <div className="max-h-64 overflow-y-auto p-1 space-y-0.5 custom-scrollbar">
                {filtered.map((m) => {
                  const isSel = selectedMap?.id === m.id;
                  const icon = getModeIconUrl(m.mode);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelectMap(m);
                        setIsOpen(false);
                        setSearchTerm("");
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        isSel
                          ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)]"
                          : "text-gray-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded overflow-hidden border border-white/10 bg-black shrink-0">
                          <img
                            src={m.imageUrl || `/maps/${m.id}.png`}
                            alt={m.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "/maps/all.png";
                            }}
                          />
                        </div>
                        {icon && (
                          <img src={icon} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                        )}
                        <span className="truncate">{m.name}</span>
                      </div>
                      {isSel && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          portalRootRef.current
        )}
    </div>
  );
}

export default function SeriesImpactPage() {
  const { t, L } = useTranslation();
  const { hiddenMaps, gameMode, setGameMode } = useAnalyticsFilters();

  const [teams, setTeams] = useState<Team[]>([]);
  const [allMaps, setAllMaps] = useState<MapType[]>([]);
  const [mapSlots, setMapSlots] = useState<(MapType | null)[]>([
    null,
    null,
    null,
    null,
    null,
  ]);
  const [region, setRegion] = useState<string>("ALL");
  const [timeRange, setTimeRange] = useState<TimeRangeValue>({
    mode: "days",
    days: "30",
    startDate: "",
    endDate: "",
  });
  const [localTeam, setLocalTeam] = useState<Team | null>(null);
  const [opponentTeam, setOpponentTeam] = useState<Team | null>(null);

  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);
  const [result, setResult] = useState<SeriesImpactResult | null>(null);

  // Selected brawler for Right Detail Panel
  const [selectedBrawler, setSelectedBrawler] = useState<SeriesImpactBrawler | null>(null);
  const [detailScopeMap, setDetailScopeMap] = useState<string>("all"); // "all" or mapName
  const [detailTab, setDetailTab] = useState<"with" | "against" | "bans">("against");
  const [detailData, setDetailData] = useState<SeriesBrawlerDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);

  // Load teams, maps & restore persisted state
  useEffect(() => {
    const loadedTeams = getAllTeams();
    setTeams(loadedTeams);
    getAvailableMaps()
      .then((maps) => {
        const cleaned = maps.filter((m) => m.name.toLowerCase().trim() !== "all");
        setAllMaps(cleaned);

        const saved = loadDashboardState<{
          mapSlotIds: (number | null)[];
          region: string;
          timeRange: TimeRangeValue;
          localTeamName: string | null;
          opponentTeamName: string | null;
          detailScopeMap: string;
          detailTab: "with" | "against" | "bans";
          result: SeriesImpactResult | null;
        }>("impact");

        if (saved) {
          if (Array.isArray(saved.mapSlotIds)) {
            setMapSlots(
              saved.mapSlotIds
                .slice(0, 5)
                .map((id) => (id !== null ? cleaned.find((m) => m.id === id) || null : null))
            );
          }
          if (saved.region) setRegion(saved.region);
          if (saved.timeRange) setTimeRange(saved.timeRange);
          if (saved.localTeamName) {
            setLocalTeam(loadedTeams.find((t) => t.name === saved.localTeamName) || null);
          }
          if (saved.opponentTeamName) {
            setOpponentTeam(loadedTeams.find((t) => t.name === saved.opponentTeamName) || null);
          }
          if (saved.detailScopeMap) setDetailScopeMap(saved.detailScopeMap);
          if (saved.detailTab) setDetailTab(saved.detailTab);
          if (saved.result) setResult(saved.result);
        }
      })
      .finally(() => {
        setIsInitializing(false);
      });
  }, []);

  // Persist Brawler Impact state automatically
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("impact", {
      mapSlotIds: mapSlots.map((m) => m?.id ?? null),
      region,
      timeRange,
      localTeamName: localTeam?.name ?? null,
      opponentTeamName: opponentTeam?.name ?? null,
      detailScopeMap,
      detailTab,
      result,
    });
  }, [
    isInitializing,
    mapSlots,
    region,
    timeRange,
    localTeam,
    opponentTeam,
    detailScopeMap,
    detailTab,
    result,
  ]);

  const availableCompMaps = useMemo(() => {
    if (!hiddenMaps || hiddenMaps.length === 0) return allMaps;
    const filtered = allMaps.filter((m) => !hiddenMaps.includes(m.id.toString()));
    return filtered.length > 0 ? filtered : allMaps;
  }, [allMaps, hiddenMaps]);

  const activeMaps = useMemo(
    () =>
      mapSlots
        .map((m, idx) =>
          m
            ? {
                mapIndex: idx,
                id: m.id,
                name: m.name,
                mode: m.mode,
                imageUrl: m.imageUrl,
              }
            : null
        )
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [mapSlots]
  );

  const runCalculation = useCallback(async () => {
    if (activeMaps.length === 0) {
      setResult(null);
      setSelectedBrawler(null);
      return;
    }
    setIsCalculating(true);
    try {
      const res = await calculateSeriesImpact({
        maps: activeMaps,
        region,
        days: timeRange.mode === "days" ? Number(timeRange.days) : 0,
        startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
        endDate: timeRange.mode === "custom" ? timeRange.endDate : undefined,
        decisiveOnly: gameMode === "set",
        localTeam,
        opponentTeam,
      });
      setResult(res);
      setSelectedBrawler((prev) => {
        if (!prev) return null;
        return res.brawlers.find((b) => b.brawlerId === prev.brawlerId) || null;
      });
    } catch (err) {
      console.error("Series impact calculation failed:", err);
    } finally {
      setIsCalculating(false);
    }
  }, [activeMaps, region, timeRange, gameMode, localTeam, opponentTeam]);

  // Auto-run automatically whenever maps or filters change
  useEffect(() => {
    if (isInitializing) return;
    if (activeMaps.length === 0) {
      setResult(null);
      setSelectedBrawler(null);
      return;
    }
    const timer = setTimeout(() => {
      runCalculation();
    }, 200);
    return () => clearTimeout(timer);
  }, [isInitializing, runCalculation, activeMaps.length]);

  // Fetch deep-dive detail when clicking a brawler or switching map scope
  useEffect(() => {
    if (!selectedBrawler) {
      setDetailData(null);
      return;
    }
    let cancelled = false;
    setIsLoadingDetail(true);

    fetchSeriesBrawlerDetail({
      brawlerId: selectedBrawler.brawlerId,
      brawlerName: selectedBrawler.brawlerName,
      mapName: detailScopeMap,
      region,
      days: timeRange.mode === "days" ? Number(timeRange.days) : 0,
      startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
      endDate: timeRange.mode === "custom" ? timeRange.endDate : undefined,
      decisiveOnly: gameMode === "set",
    })
      .then((d) => {
        if (!cancelled) setDetailData(d);
      })
      .catch((err) => console.error("Detail fetch error:", err))
      .finally(() => {
        if (!cancelled) setIsLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedBrawler?.brawlerId, detailScopeMap, region, timeRange, gameMode]);

  const handleSelectSlot = (index: number, map: MapType | null) => {
    setMapSlots((prev) => {
      const next = [...prev];
      next[index] = map;
      return next;
    });
  };

  const handleClickBrawler = (b: SeriesImpactBrawler) => {
    if (selectedBrawler?.brawlerId === b.brawlerId) {
      setSelectedBrawler(null);
      return;
    }
    setSelectedBrawler(b);
    const bestMap = b.perMap.find((m) => m.mapIndex === b.bestMapIndex);
    setDetailScopeMap(bestMap ? bestMap.mapName : "all");
    setDetailTab("against");
  };

  const renderActionBadge = (badge: SeriesActionBadge | null) => {
    if (!badge) return null;
    const mNum = badge.targetMapIndex + 1;
    if (badge.type === "burn") {
      return (
        <span
          className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/35 shrink-0"
          title={L(badge.reasonEn, badge.reasonJa)}
        >
          {L(`BURN M${mNum}`, `M${mNum}消費`)}
        </span>
      );
    }
    return (
      <span
        className="px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/35 shrink-0"
        title={L(badge.reasonEn, badge.reasonJa)}
      >
        {L(`SAVE M${mNum}`, `M${mNum}温存`)}
      </span>
    );
  };

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-500">
      {/* ============================================================ */}
      {/* 1. CLEAN HEADER                                              */}
      {/* ============================================================ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
            <span className="text-primary">{L("Brawler", "キャラ")}</span>{" "}
            {L("Impact", "インパクト")}
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            {L(
              "Shows brawler impact depending on your selected maps",
              "選択したマップ構成に応じたキャラクターの重要度を表示"
            )}
          </p>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. 3-COLUMN WORKSPACE: FILTERS | LIST | DETAIL PANEL         */}
      {/* ============================================================ */}
      <div
        className={`grid grid-cols-1 gap-4 items-start transition-all ${
          selectedBrawler
            ? "xl:grid-cols-[340px_1fr_410px]"
            : "xl:grid-cols-[360px_1fr]"
        }`}
      >
        {/* ============ COL 1: FILTERS CONSOLE ============ */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl space-y-4">
          <div className="border-b border-white/10 pb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-white/70" />
              <span className="text-xs font-black uppercase tracking-wider text-white">
                {t("common.filters")}
              </span>
            </div>
            <span className="text-[10px] font-black text-primary tabular-nums">
              {activeMaps.length} / 5 {t("common.maps")}
            </span>
          </div>

          {/* 1. 5 MAPS IN ORDER (M1 -> M5) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-primary" />
                {L("Maps (M1 → M5)", "マップ（M1 → M5）")}
              </span>
              {activeMaps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMapSlots([null, null, null, null, null])}
                  className="text-[10px] text-primary hover:underline font-bold"
                >
                  {t("common.reset")}
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {[0, 1, 2, 3, 4].map((idx) => (
                <MapSlotPicker
                  key={idx}
                  mapNumber={idx + 1}
                  weight={SERIES_MAP_WEIGHTS[idx]}
                  maps={availableCompMaps}
                  selectedMap={mapSlots[idx]}
                  onSelectMap={(m) => handleSelectSlot(idx, m)}
                />
              ))}
            </div>
          </div>

          {/* 2. DATE RANGE & MODE */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {t("brawlers.dateRangeMode")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <TimeRangeControl value={timeRange} onChange={setTimeRange} />
              <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40">
                {(["game", "set"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setGameMode(mode)}
                    className={`px-2.5 py-1 text-[10px] font-black rounded-lg transition-all ${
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
          </div>

          {/* 3. REGION */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {t("common.region")}
            </span>
            <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 gap-1">
              {REGIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegion(r)}
                  className={`flex-1 py-1.5 text-[10px] font-black rounded-lg transition-all ${
                    region === r
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* 4. OPTIONAL TEAMS (LOCAL / OPPONENT) */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {t("common.teams")}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] font-black text-primary uppercase truncate flex items-center gap-1">
                    <Users className="w-3 h-3 shrink-0" />
                    {L("Local", "自チーム")}
                  </span>
                  {localTeam && (
                    <button
                      type="button"
                      onClick={() => setLocalTeam(null)}
                      className="text-[9.5px] text-primary hover:underline font-bold"
                    >
                      {t("common.clear")}
                    </button>
                  )}
                </div>
                <TeamSelector
                  teams={teams}
                  selectedTeam={localTeam}
                  onSelectTeam={setLocalTeam}
                  variant="compact"
                />
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] font-black text-red-400 uppercase truncate flex items-center gap-1">
                    <Users className="w-3 h-3 shrink-0" />
                    {L("Opponent", "相手")}
                  </span>
                  {opponentTeam && (
                    <button
                      type="button"
                      onClick={() => setOpponentTeam(null)}
                      className="text-[9.5px] text-red-400 hover:underline font-bold"
                    >
                      {t("common.clear")}
                    </button>
                  )}
                </div>
                <TeamSelector
                  teams={teams}
                  selectedTeam={opponentTeam}
                  onSelectTeam={setOpponentTeam}
                  variant="compact"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ============ COL 2: TOP BRAWLERS LIST ============ */}
        <div className="min-w-0">
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-primary shrink-0" />
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  {L(
                    `Top Brawlers (${result?.brawlers.length || 0})`,
                    `重要キャラクター一覧（${result?.brawlers.length || 0}体）`
                  )}
                </h2>
                {isCalculating && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                )}
              </div>

              <span className="text-[9px] font-black uppercase text-gray-500">
                {L("Click a brawler for stats", "キャラをクリックして詳細表示")}
              </span>
            </div>

            {activeMaps.length === 0 ? (
              <div className="p-14 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-white/10 flex items-center justify-center mx-auto">
                  <Layers className="w-6 h-6 text-primary" />
                </div>
                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                  {L("Select Maps (M1 – M5)", "マップ（M1〜M5）を選択")}
                </h3>
                <p className="text-xs text-gray-400 max-w-md mx-auto">
                  {L(
                    "Choose 2 to 5 maps on the left to see the highest-impact brawlers appearing across multiple maps.",
                    "左のフィルターで2〜5マップを選ぶと、複数マップでTop15に入る重要キャラが表示されます。"
                  )}
                </p>
              </div>
            ) : isCalculating && !result ? (
              <div className="p-12 text-center space-y-2">
                <Loader2 className="w-7 h-7 animate-spin text-primary mx-auto" />
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  {t("common.loadingData")}
                </p>
              </div>
            ) : result && result.brawlers.length === 0 ? (
              <div className="p-12 text-center">
                <p className="text-xs font-bold text-gray-400">
                  {L(
                    "No brawlers in Top 15 across ≥2 maps for these filters.",
                    "この条件で2マップ以上Top15に入るキャラが見つかりませんでした。"
                  )}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {(result?.brawlers || []).map((b, idx) => {
                  const isSel = selectedBrawler?.brawlerId === b.brawlerId;
                  return (
                    <button
                      key={b.brawlerId}
                      type="button"
                      onClick={() => handleClickBrawler(b)}
                      className={`w-full px-3.5 py-2.5 text-left transition-all flex items-center justify-between gap-3 ${
                        isSel
                          ? "bg-primary/15 border-l-2 border-l-primary"
                          : "hover:bg-white/[0.04] border-l-2 border-l-transparent"
                      }`}
                    >
                      {/* LEFT: Rank + Avatar + Name + M1..M5 Chips */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`text-xs font-black w-5 text-right tabular-nums shrink-0 ${
                            idx < 3 ? "text-primary" : "text-gray-500"
                          }`}
                        >
                          #{idx + 1}
                        </span>

                        <div
                          className={`w-10 h-10 rounded-lg overflow-hidden p-0.5 border shrink-0 ${
                            isSel
                              ? "bg-primary/20 border-primary"
                              : "bg-black/50 border-white/10"
                          }`}
                        >
                          <BrawlerImage
                            id={b.brawlerId}
                            name={b.brawlerName}
                            className="w-full h-full"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-black text-white uppercase tracking-tight truncate">
                              {b.brawlerName}
                            </span>
                            {localTeam && renderActionBadge(b.actionBadge)}
                          </div>

                          {/* Map presence chips (M1..M5) */}
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {b.perMap.map((pm) => (
                              <span
                                key={pm.mapIndex}
                                className={`text-[9px] font-black px-1.5 py-0.5 rounded border tabular-nums ${
                                  pm.isTop15
                                    ? "bg-primary/15 text-primary border-primary/35"
                                    : "bg-black/40 text-gray-600 border-white/5"
                                }`}
                                title={`${pm.mapName}: ${pm.rank ? `#${pm.rank}` : "—"} (${pm.pickRate.toFixed(1)}% PR)`}
                              >
                                M{pm.mapIndex + 1}
                                {pm.rank && pm.isTop15 ? ` #${pm.rank}` : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* RIGHT: Clean separated columns -> PR | BR | WR | AVG POS */}
                      <div className="flex items-center gap-3.5 shrink-0 text-center">
                        <div className="hidden sm:block w-11">
                          <div className="text-[8.5px] font-black uppercase text-gray-500">
                            {L("PR", "採用")}
                          </div>
                          <div className="text-[11px] font-bold text-gray-200 tabular-nums mt-0.5">
                            {b.avgPickRate.toFixed(1)}%
                          </div>
                        </div>

                        <div className="hidden sm:block w-11">
                          <div className="text-[8.5px] font-black uppercase text-gray-500">
                            {L("BR", "BAN率")}
                          </div>
                          <div className="text-[11px] font-bold text-red-400 tabular-nums mt-0.5">
                            {b.avgBanRate.toFixed(1)}%
                          </div>
                        </div>

                        <div className="hidden md:block w-11">
                          <div className="text-[8.5px] font-black uppercase text-gray-500">
                            {L("WR", "勝率")}
                          </div>
                          <div
                            className={`text-[11px] font-black tabular-nums mt-0.5 ${getWinRateColor(
                              b.avgWinRate
                            )}`}
                          >
                            {b.avgWinRate.toFixed(1)}%
                          </div>
                        </div>

                        <div className="min-w-[58px] bg-black/50 border border-white/10 rounded-lg px-2 py-1 text-center">
                          <div className="text-[8px] font-black uppercase text-gray-500 leading-none">
                            {L("AVG POS", "平均順位")}
                          </div>
                          <div className="text-xs font-black text-primary tabular-nums mt-0.5">
                            #{b.avgPos.toFixed(1)}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ============ COL 3: BRAWLER DETAIL PANEL (OPENS ON CLICK) ============ */}
        {selectedBrawler && (
          <div className="border border-white/15 rounded-xl bg-[#0c1017]/85 backdrop-blur-xl p-4 shadow-2xl space-y-4 animate-in fade-in slide-in-from-right-4 duration-300 xl:sticky xl:top-4">
            {/* Detail Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-black/60 border border-white/15 p-1 shrink-0 overflow-hidden">
                  <BrawlerImage
                    id={selectedBrawler.brawlerId}
                    name={selectedBrawler.brawlerName}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-black text-white uppercase tracking-tight truncate">
                      {selectedBrawler.brawlerName}
                    </h2>
                    {localTeam && renderActionBadge(selectedBrawler.actionBadge)}
                  </div>
                  <div className="text-[10px] font-bold text-gray-400 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>
                      {L("Avg Pos:", "平均順位:")}{" "}
                      <strong className="text-primary">
                        #{selectedBrawler.avgPos.toFixed(1)}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Top 15:{" "}
                      <strong className="text-white">
                        {selectedBrawler.top15Count}/{activeMaps.length}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      {L("WR:", "勝率:")}{" "}
                      <strong className={getWinRateColor(selectedBrawler.avgWinRate)}>
                        {selectedBrawler.avgWinRate.toFixed(1)}%
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedBrawler(null)}
                className="p-1.5 rounded-lg bg-black/40 border border-white/10 text-gray-400 hover:text-white hover:bg-white/10 transition-all shrink-0"
                title={t("common.close")}
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            {/* PER-MAP BREAKDOWN (M1 -> M5) — CLICK TO FILTER STATS BELOW */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  {L("Maps Breakdown", "マップ別成績")}
                </span>
                <button
                  type="button"
                  onClick={() => setDetailScopeMap("all")}
                  className={`text-[9.5px] font-black px-2 py-0.5 rounded-md border transition-all ${
                    detailScopeMap === "all"
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] border-[var(--filter-active-border)]"
                      : "bg-black/40 text-gray-400 border-white/10 hover:text-white"
                  }`}
                >
                  {L("All Maps", "全マップ")}
                </button>
              </div>

              {/* Column Headers for Maps Breakdown */}
              <div
                className="grid items-center px-2.5 pb-1 border-b border-white/10 text-[9px] font-black uppercase tracking-widest text-gray-500"
                style={{ gridTemplateColumns: "1fr 48px 46px 46px" }}
              >
                <span>{t("common.map")}</span>
                <span className="text-right">{L("AVG", "順位")}</span>
                <span className="text-right">{L("PR", "採用")}</span>
                <span className="text-right">{L("WR", "勝率")}</span>
              </div>

              <div className="space-y-1">
                {selectedBrawler.perMap.map((pm) => {
                  const isScoped = detailScopeMap === pm.mapName;
                  const icon = getModeIconUrl(pm.mode);
                  return (
                    <button
                      key={pm.mapIndex}
                      type="button"
                      onClick={() => setDetailScopeMap(pm.mapName)}
                      className={`w-full px-2.5 py-2 rounded-lg border text-left transition-all grid items-center gap-1 ${
                        isScoped
                          ? "bg-[var(--filter-active-bg)] border-[var(--filter-active-border)]"
                          : "bg-black/35 border-white/10 hover:border-white/20"
                      }`}
                      style={{ gridTemplateColumns: "1fr 48px 46px 46px" }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                            pm.isTop15
                              ? "bg-primary text-[var(--color-on-primary)]"
                              : "bg-white/10 text-gray-500"
                          }`}
                        >
                          M{pm.mapIndex + 1}
                        </span>
                        {icon && (
                          <img src={icon} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                        )}
                        <span className="text-[11px] font-black text-white truncate">
                          {pm.mapName}
                        </span>
                      </div>

                      <span
                        className={`text-[11px] font-black tabular-nums text-right ${
                          pm.isTop15 ? "text-primary" : "text-gray-500"
                        }`}
                      >
                        {pm.rank !== null ? `#${Number.isInteger(pm.rank) ? pm.rank : pm.rank.toFixed(1)}` : "—"}
                      </span>

                      <span className="text-[11px] font-bold text-gray-300 tabular-nums text-right">
                        {pm.pickRate.toFixed(1)}%
                      </span>

                      <span className={`text-[11px] font-black tabular-nums text-right ${getWinRateColor(pm.winRate)}`}>
                        {pm.games > 0 ? `${pm.winRate.toFixed(1)}%` : "—"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* BEST WITH / BEST AGAINST / BEST BANS TABS */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[9.5px] font-black text-primary uppercase tracking-wider truncate">
                  {detailScopeMap === "all"
                    ? L("All Maps", "全マップ")
                    : detailScopeMap}
                </span>
              </div>

              <div className="flex rounded-xl p-1 border border-white/10 bg-black/40 gap-1">
                {(
                  [
                    {
                      id: "with",
                      label: L("Best With", "味方相性"),
                      icon: <Shield className="w-3 h-3" />,
                    },
                    {
                      id: "against",
                      label: L("Best Against", "有利対面"),
                      icon: <Swords className="w-3 h-3" />,
                    },
                    {
                      id: "bans",
                      label: L("Best Bans", "おすすめBAN"),
                      icon: <Ban className="w-3 h-3" />,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className={`flex-1 py-1.5 px-2 text-[10px] font-black uppercase rounded-lg transition-all flex items-center justify-center gap-1 ${
                      detailTab === tab.id
                        ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] border border-[var(--filter-active-border)] shadow"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                  </button>
                ))}
              </div>

              {isLoadingDetail ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span>{t("common.loading")}</span>
                </div>
              ) : (
                <div className="space-y-1 max-h-[290px] overflow-y-auto pr-0.5 custom-scrollbar">
                  {(() => {
                    const list =
                      detailTab === "with"
                        ? detailData?.bestWith || []
                        : detailTab === "against"
                        ? detailData?.bestAgainst || []
                        : detailData?.bestBans || [];

                    if (list.length === 0) {
                      return (
                        <div className="py-6 text-center text-xs text-gray-500 font-bold">
                          {t("common.noData")}
                        </div>
                      );
                    }

                    return list.map((item, idx) => (
                      <div
                        key={`${item.brawlerId}-${idx}`}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-black/35 border border-white/5 hover:border-white/15 transition-colors text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-black text-gray-500 w-4 text-right">
                            {idx + 1}
                          </span>
                          <div className="w-6 h-6 rounded-md bg-black/50 border border-white/10 overflow-hidden shrink-0">
                            <BrawlerImage
                              id={Number(item.brawlerId)}
                              name={item.brawlerName}
                              className="w-full h-full"
                            />
                          </div>
                          <span className="font-black text-white text-[11px] uppercase truncate">
                            {item.brawlerName}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-[11px] font-bold tabular-nums shrink-0">
                          <span className="text-gray-400">
                            {item.games}
                            {detailTab === "bans" ? "B" : "G"}
                          </span>
                          <span
                            className={`font-black w-11 text-right ${getWinRateColor(
                              item.winRate
                            )}`}
                          >
                            {item.winRate.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
