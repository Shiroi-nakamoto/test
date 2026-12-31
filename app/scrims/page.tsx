"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Swords,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  Flame,
  ShieldAlert,
  Gamepad2,
  MapPin,
  Search,
  X as XIcon,
  Check,
  RotateCcw,
} from "lucide-react";
import {
  getScrimsDashboardData,
  ScrimMatchup,
  MostActiveTeam,
  ModeCount,
} from "@/lib/analytics/scrims";
import { getAllTeams, REGIONS, Team, getTeamsByRegion } from "@/lib/teams";
import TeamSelector from "@/components/analytics/TeamSelector";
import TimeRangeControl, { TimeRangeValue } from "@/components/analytics/TimeRangeControl";
import activeMapsData from "@/data/active_maps.json";
import { useTranslation } from "@/lib/i18n";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";

// Map lookup helper
const mapIdToImage = new Map<number, string>();
const mapNameToImage = new Map<string, string>();
for (const m of activeMapsData as any[]) {
  if (m.id && m.imageUrl) mapIdToImage.set(m.id, m.imageUrl);
  if (m.name && m.imageUrl) mapNameToImage.set(m.name.toLowerCase(), m.imageUrl);
}

function getMapImageUrl(mapName: string, mapId?: number): string {
  if (mapId && mapIdToImage.has(mapId)) return mapIdToImage.get(mapId)!;
  if (mapName && mapNameToImage.has(mapName.toLowerCase())) {
    return mapNameToImage.get(mapName.toLowerCase())!;
  }
  return `/maps/${mapId || 15000000}.png`;
}

// Brawler icon component
function BrawlerIcon({
  id,
  name,
  isBan = false,
}: {
  id: number | null;
  name?: string;
  isBan?: boolean;
}) {
  return (
    <div
      className={`w-7 h-7 rounded bg-black/60 border border-white/10 flex-shrink-0 overflow-hidden relative ${
        isBan ? "grayscale contrast-125 opacity-70 ring-1 ring-red-500/40" : ""
      }`}
      title={isBan ? `Ban: ${name || "Unknown"}` : name || "Brawler"}
    >
      <img
        src={id ? `/brawlers/${id}.png` : "/brawlers/default.png"}
        alt={name || "brawler"}
        className="w-full h-full object-cover"
        onError={(e) => {
          (e.target as HTMLImageElement).src = "/brawlers/default.png";
        }}
      />
    </div>
  );
}

// Player Pick + Ban Pair component
function PlayerPickAndBan({
  pick,
}: {
  pick: { id: number | null; name: string; banId: number | null; banName: string };
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <BrawlerIcon id={pick.id} name={pick.name} />
      {pick.banId || pick.banName ? (
        <div className="w-5 h-5 rounded bg-black/60 border border-white/10 flex-shrink-0 overflow-hidden grayscale opacity-70">
          <img
            src={pick.banId ? `/brawlers/${pick.banId}.png` : "/brawlers/default.png"}
            alt={pick.banName || "ban"}
            className="w-full h-full object-cover"
            title={`Ban: ${pick.banName}`}
            onError={(e) => {
              (e.target as HTMLImageElement).src = "/brawlers/default.png";
            }}
          />
        </div>
      ) : (
        <div className="w-5 h-5 rounded border border-dashed border-white/10" />
      )}
    </div>
  );
}

/**
 * MultiMapSelector: Selector de mapas compacto con misma proporción que el selector de equipos
 * Permite seleccionar 1 o varios mapas para filtrar coincidencias en scrims
 */
function MultiMapSelector({
  availableMaps,
  selectedMaps,
  onToggleMap,
  onClear,
}: {
  availableMaps: { name: string; mode?: string; imageUrl?: string }[];
  selectedMaps: string[];
  onToggleMap: (mapName: string) => void;
  onClear: () => void;
}) {
  const { t, L } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const portalRootRef = useRef<HTMLDivElement | null>(null);
  const [dropdownStyle, setDropdownStyle] = useState<{ top: number; left: number; width: number } | null>(null);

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
        width: Math.max(rect.width, 240),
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
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return availableMaps;
    const q = searchTerm.toLowerCase();
    return availableMaps.filter((m) => m.name.toLowerCase().includes(q));
  }, [availableMaps, searchTerm]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
        className="flex items-center justify-between w-full h-10 px-3 rounded-xl bg-black/40 border border-white/10 hover:border-white/25 transition-all duration-200"
      >
        <div className="flex items-center space-x-2.5 overflow-hidden">
          {selectedMaps.length > 0 ? (
            <>
              <div className="relative w-6 h-6 rounded overflow-hidden bg-black border border-white/20 flex-shrink-0">
                <img
                  src={getMapImageUrl(selectedMaps[0])}
                  alt={selectedMaps[0]}
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="text-xs font-bold text-primary truncate">
                {selectedMaps.length === 1 ? selectedMaps[0] : L(`${selectedMaps.length} Maps`, `${selectedMaps.length} マップ`)}
              </span>
            </>
          ) : (
            <div className="flex items-center space-x-2 text-gray-400 text-xs">
              <MapPin className="w-4 h-4" />
              <span>{t("scrims.selectMaps")}</span>
            </div>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && portalRootRef.current && dropdownStyle && createPortal(
        <div
          style={{
            position: "absolute",
            top: dropdownStyle.top,
            left: dropdownStyle.left,
            width: dropdownStyle.width,
            zIndex: 2147483647,
          }}
        >
          <div className="mt-2 rounded-xl bg-[#0d1117] border border-gray-700 shadow-2xl overflow-hidden">
            <div className="p-2 border-b border-gray-800 bg-gray-900 flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-gray-400 ml-1" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("common.searchMaps")}
                className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
              />
              {selectedMaps.length > 0 && (
                <button
                  onClick={onClear}
                  className="text-[10px] text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-white/5"
                  title={t("scrims.clearAll")}
                >
                  {t("common.clear")}
                </button>
              )}
            </div>

            <div className="max-h-60 overflow-y-auto p-1.5 space-y-1">
              {filtered.map((map) => {
                const isSelected = selectedMaps.includes(map.name);
                return (
                  <button
                    key={map.name}
                    type="button"
                    onClick={() => onToggleMap(map.name)}
                    className={`flex items-center justify-between w-full p-2 rounded-lg text-xs font-bold transition-colors ${
                      isSelected
                        ? "bg-primary/20 text-primary border border-primary/30"
                        : "text-gray-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className="w-6 h-6 rounded overflow-hidden bg-black flex-shrink-0 border border-white/10">
                        <img
                          src={getMapImageUrl(map.name)}
                          alt={map.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="truncate">{map.name}</span>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-primary flex-shrink-0 ml-1" />}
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

const DEFAULT_TIME_RANGE: TimeRangeValue = {
  mode: "days",
  days: "30",
  startDate: "",
  endDate: "",
};

export default function ScrimsPage() {
  const { t, L } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [matchups, setMatchups] = useState<ScrimMatchup[]>([]);
  const [mostActive, setMostActive] = useState<MostActiveTeam[]>([]);
  const [modesPlayed, setModesPlayed] = useState<ModeCount[]>([]);

  const [isInitializing, setIsInitializing] = useState(true);
  // Filters
  const [regionFilter, setRegionFilter] = useState<string>("ALL");
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [selectedMaps, setSelectedMaps] = useState<string[]>([]);
  const [timeRange, setTimeRange] = useState<TimeRangeValue>(DEFAULT_TIME_RANGE);

  // Expanded Scrims Accordion
  const [expandedScrims, setExpandedScrims] = useState<Record<string, boolean>>({});

  // Pro teams Tier S & Tier A only
  const allProTeams = useMemo(() => {
    return getAllTeams().filter((t) => t.tier === "S" || t.tier === "A");
  }, []);

  // Restore persisted scrims filters (auto-resets after inactivity TTL)
  useEffect(() => {
    const saved = loadDashboardState<{
      regionFilter: string;
      teamName: string | null;
      selectedMaps: string[];
      timeRange: TimeRangeValue;
    }>("scrims");

    if (saved) {
      if (saved.regionFilter) setRegionFilter(saved.regionFilter);
      if (saved.teamName) {
        setSelectedTeam(allProTeams.find((t) => t.name === saved.teamName) || null);
      }
      if (Array.isArray(saved.selectedMaps)) setSelectedMaps(saved.selectedMaps);
      if (saved.timeRange) setTimeRange(saved.timeRange);
    }
    setIsInitializing(false);
  }, [allProTeams]);

  // Persist scrims filters
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("scrims", {
      regionFilter,
      teamName: selectedTeam?.name ?? null,
      selectedMaps,
      timeRange,
    });
  }, [isInitializing, regionFilter, selectedTeam, selectedMaps, timeRange]);

  const teamsInRegion = useMemo(() => {
    return getTeamsByRegion(allProTeams, regionFilter);
  }, [allProTeams, regionFilter]);

  // Lista de mapas únicos jugados en las scrims
  const availableScrimMaps = useMemo(() => {
    const mapSet = new Set<string>();
    matchups.forEach((m) => {
      m.sets.forEach((s) => {
        if (s.map) mapSet.add(s.map);
      });
    });
    return Array.from(mapSet)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name }));
  }, [matchups]);

  const toggleExpand = (id: string) => {
    setExpandedScrims((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleToggleMap = (mapName: string) => {
    setSelectedMaps((prev) =>
      prev.includes(mapName) ? prev.filter((m) => m !== mapName) : [...prev, mapName]
    );
  };

  const handleResetFilters = () => {
    setRegionFilter("ALL");
    setSelectedTeam(null);
    setSelectedMaps([]);
    setTimeRange(DEFAULT_TIME_RANGE);
  };

  const isFiltered =
    regionFilter !== "ALL" ||
    selectedTeam !== null ||
    selectedMaps.length > 0 ||
    timeRange.mode !== "days" ||
    timeRange.days !== "30";

  // Fetch data
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const days =
        timeRange.mode === "days"
          ? timeRange.days === "0"
            ? 0
            : parseInt(timeRange.days, 10) || 30
          : undefined;

      const data = await getScrimsDashboardData({
        team: selectedTeam ? selectedTeam.name : "ALL",
        region: regionFilter,
        days: timeRange.mode === "days" ? days : undefined,
        startDate: timeRange.mode === "custom" && timeRange.startDate ? timeRange.startDate : undefined,
        endDate: timeRange.mode === "custom" && timeRange.endDate ? timeRange.endDate : undefined,
      });

      setMatchups(data.matchups);
      setMostActive(data.mostActive);
      setModesPlayed(data.modesPlayed);
    } catch (err) {
      console.error("Error loading scrims dashboard data:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedTeam, regionFilter, timeRange]);

  useEffect(() => {
    if (isInitializing) return;
    fetchData();
  }, [isInitializing, fetchData]);

  // Filtrado por mapas: si se seleccionan mapas, la scrim debe contener TODAS las coincidencias seleccionadas
  const displayedMatchups = useMemo(() => {
    if (selectedMaps.length === 0) return matchups;
    return matchups.filter((m) => {
      const scrimMapNames = new Set(m.sets.map((s) => s.map.toLowerCase()));
      return selectedMaps.every((selMap) => scrimMapNames.has(selMap.toLowerCase()));
    });
  }, [matchups, selectedMaps]);

  return (
    <div className="w-full space-y-5">
      {/* HEADER */}
      <div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
          <span className="text-primary">{t("scrims.title")}</span> {t("scrims.dashboard")}
        </h1>
        <p className="text-xs text-gray-400 mt-1">
          {t("scrims.subtitle")}
        </p>
      </div>

      {/* ============ TOP FILTERS BAR (FOTO 2/3: MISMAS PROPORCIONES, ALTURAS Y SEPARACIONES) ============ */}
      <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl">
        <div className="flex flex-wrap items-end gap-6">
          {/* 1. DATE RANGE */}
          <div className="flex flex-col">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">
              {t("teams.dateRange")}
            </span>
            <TimeRangeControl value={timeRange} onChange={setTimeRange} />
          </div>

          {/* 2. REGION SELECTOR */}
          <div className="flex flex-col">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 block">
              {t("common.region")}
            </span>
            <div className="flex rounded-xl p-1 border border-white/10 shadow-inner flex-wrap">
              {REGIONS.map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    setRegionFilter(r);
                    setSelectedTeam(null);
                  }}
                  className={`px-3 py-1 text-[10px] font-black rounded-lg transition-all ${
                    regionFilter === r
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* 3. TEAM SELECTOR (CON ALTURA COMPACTA h-10 Y MISMA PROPORCIÓN) */}
          <div className="w-48 flex flex-col">
            <div className="flex items-center justify-between mb-1.5 h-4">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                {t("common.team")}
              </span>
              {selectedTeam && (
                <button
                  onClick={() => setSelectedTeam(null)}
                  className="text-[10px] text-primary hover:underline font-bold"
                >
                  {t("common.clear")}
                </button>
              )}
            </div>
            <TeamSelector
              teams={teamsInRegion}
              selectedTeam={selectedTeam}
              onSelectTeam={(t) => setSelectedTeam(t)}
              variant="compact"
            />
          </div>

          {/* 4. MAP SELECTOR (MULTI-SELECCIÓN CON COINCIDENCIAS Y MISMA PROPORCIÓN) */}
          <div className="w-48 flex flex-col">
            <div className="flex items-center justify-between mb-1.5 h-4">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                {t("common.maps")}
              </span>
              {selectedMaps.length > 0 && (
                <button
                  onClick={() => setSelectedMaps([])}
                  className="text-[10px] text-primary hover:underline font-bold"
                >
                  {t("common.clear")} ({selectedMaps.length})
                </button>
              )}
            </div>
            <MultiMapSelector
              availableMaps={availableScrimMaps}
              selectedMaps={selectedMaps}
              onToggleMap={handleToggleMap}
              onClear={() => setSelectedMaps([])}
            />
          </div>

          {/* 5. CLEAR ALL BUTTON (RESET A LO DEFAULT) */}
          <div className="flex flex-col">
            <div className="mb-1.5 h-4" />
            <button
              onClick={handleResetFilters}
              disabled={!isFiltered}
              className={`h-10 px-4 rounded-xl flex items-center gap-2 text-xs font-black transition-all ${
                isFiltered
                  ? "bg-primary text-black hover:bg-primary/90 shadow-lg shadow-primary/20 cursor-pointer active:scale-95"
                  : "bg-white/5 text-gray-500 border border-white/5 cursor-not-allowed opacity-40"
              }`}
              title={t("scrims.resetFilters")}
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isFiltered ? "text-black" : "text-gray-500"}`} />
              <span>{t("scrims.clearAll")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* MAIN TWO-COLUMN CONTENT */}
      <div className="flex flex-col lg:flex-row gap-5 w-full">
        {/* ============ LEFT COLUMN: MOST ACTIVE & MODES PLAYED ============ */}
        <div className="lg:w-72 flex-shrink-0 space-y-4">
          {/* MOST ACTIVE CARD */}
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  {t("scrims.mostActive")}
                </span>
              </div>
              <span className="text-[10px] text-gray-400 font-bold">{t("scrims.setRecord")}</span>
            </div>

            {loading ? (
              <div className="space-y-2 py-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-8 bg-white/5 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : mostActive.length === 0 ? (
              <div className="text-center py-4 text-xs text-gray-400">{t("scrims.noScrims")}</div>
            ) : (
              <div className="space-y-1.5">
                {mostActive.slice(0, 10).map((team, idx) => (
                  <div
                    key={team.name}
                    onClick={() => {
                      const found = allProTeams.find((t) => t.name === team.name);
                      if (found) setSelectedTeam(found);
                    }}
                    className="flex items-center justify-between p-2 rounded-lg bg-black/30 hover:bg-white/5 border border-white/5 transition-all cursor-pointer text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-bold text-gray-400 w-3">
                        {idx + 1}
                      </span>
                      <div className="w-6 h-6 rounded bg-black/40 border border-white/10 overflow-hidden flex-shrink-0">
                        <img
                          src={team.logo}
                          alt={team.name}
                          className="w-full h-full object-contain p-0.5"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = "/team/default.png";
                          }}
                        />
                      </div>
                      <span className="font-black text-white truncate text-[11px]">
                        {team.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-black">
                      <span className="text-green-400">{team.wins}W</span>
                      <span className="text-red-400">{team.losses}L</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* MODES PLAYED CARD */}
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div className="flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 text-primary" />
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  {t("scrims.modesPlayed")}
                </span>
              </div>
              <span className="text-[10px] text-gray-400 font-bold">{t("common.sets")}</span>
            </div>

            {loading ? (
              <div className="space-y-2 py-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-9 bg-white/5 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : modesPlayed.length === 0 ? (
              <div className="text-center py-4 text-xs text-gray-400">{t("common.noData")}</div>
            ) : (
              <div className="space-y-1.5">
                {modesPlayed.map((m) => (
                  <div
                    key={m.mode}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-black/40 border border-white/10 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded overflow-hidden flex-shrink-0">
                        <img
                          src={m.iconUrl}
                          alt={m.label}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <span className="font-black text-white text-xs">{m.label}</span>
                    </div>
                    <span className="font-black text-yellow-400 bg-white/5 px-2.5 py-0.5 rounded-md border border-white/10 text-xs">
                      {m.count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ============ RIGHT / CENTER COLUMN: MATCHUPS & SETS ============ */}
        <div className="flex-1 space-y-2.5 min-w-0">
          {/* MATCHUPS LIST */}
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-16 border border-white/10 rounded-xl bg-[#0c1017]/70 animate-pulse"
                />
              ))}
            </div>
          ) : displayedMatchups.length === 0 ? (
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-12 text-center text-gray-400">
              <Swords className="w-8 h-8 mx-auto mb-2 opacity-40 text-primary" />
              <p className="text-sm">{L("No Tier S/A scrim matchups found with current filters.", "現在の条件に一致するTier S/Aスクリムが見つかりません。")}</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {displayedMatchups.map((matchup) => {
                const isExpanded = !!expandedScrims[matchup.id];
                const t1Won = matchup.scoreT1 > matchup.scoreT2;
                const t2Won = matchup.scoreT2 > matchup.scoreT1;

                return (
                  <div
                    key={matchup.id}
                    className="border border-white/10 rounded-xl bg-[#0c1017]/80 backdrop-blur-xl overflow-hidden shadow-lg transition-all"
                  >
                    {/* ACCORDION SUMMARY BAR: PERFECT COLUMN ALIGNMENT */}
                    <div
                      onClick={() => toggleExpand(matchup.id)}
                      className="px-4 py-2.5 cursor-pointer flex items-center justify-between gap-4 select-none hover:bg-white/5 transition-colors"
                    >
                      {/* Left: Global Bans Prediction (ANCHO FIJO PARA ALINEAR PERFECTAMENTE) */}
                      <div className="w-[180px] flex-shrink-0 flex items-center">
                        <div
                          className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1.5 rounded-lg border border-white/10 w-full"
                          title={
                            matchup.gbStatus === "not_enough_sets"
                              ? L("Scrims with 4 or fewer sets do not attempt to predict global bans", "4セット以下のスクリムではグローバルBAN予測を行いません")
                              : L("Predicted Global Bans", "予測グローバルBAN")
                          }
                        >
                          <ShieldAlert className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0" />
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mr-0.5">
                            G.B.
                          </span>
                          {matchup.gbStatus === "bans" && matchup.predictedGlobalBans.length > 0 ? (
                            <div className="flex items-center gap-1">
                              {matchup.predictedGlobalBans.map((gb) => (
                                <BrawlerIcon key={gb.id} id={gb.id} name={gb.name} isBan />
                              ))}
                            </div>
                          ) : matchup.gbStatus === "not_enough_sets" ? (
                            <span className="text-[10px] text-gray-400 font-bold italic truncate">
                              {L("Not enough sets", "セット数不足")}
                            </span>
                          ) : (
                            <span className="text-[10px] text-gray-400 font-bold italic truncate">
                              {L("(Probably no G.B.)", "（グロバンなし推定）")}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Center: LOGO T1 + NAME T1 - SCORE T1 - SCORE T2 - NAME T2 + LOGO T2 (TOTALMENTE CENTRADO Y RECTO) */}
                      <div className="flex items-center justify-center gap-4 flex-1">
                        {/* Team 1 */}
                        <div className="flex items-center gap-2.5 flex-1 justify-end">
                          <span
                            className={`font-black text-sm tracking-wide truncate ${
                              t1Won ? "text-white" : "text-gray-400"
                            }`}
                          >
                            {matchup.team1Name}
                          </span>
                          <div className="w-7 h-7 rounded bg-black/40 border border-white/10 overflow-hidden flex-shrink-0 p-0.5">
                            <img
                              src={matchup.team1Logo}
                              alt={matchup.team1Name}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/team/default.png";
                              }}
                            />
                          </div>
                        </div>

                        {/* Scores */}
                        <div className="flex items-center gap-2.5 bg-black/50 px-3.5 py-1 rounded-lg border border-white/10 shadow-inner flex-shrink-0">
                          <span
                            className={`text-lg font-black ${
                              t1Won
                                ? "text-green-400"
                                : t2Won
                                ? "text-red-400"
                                : "text-white"
                            }`}
                          >
                            {matchup.scoreT1}
                          </span>
                          <span className="text-gray-400 font-black">-</span>
                          <span
                            className={`text-lg font-black ${
                              t2Won
                                ? "text-green-400"
                                : t1Won
                                ? "text-red-400"
                                : "text-white"
                            }`}
                          >
                            {matchup.scoreT2}
                          </span>
                        </div>

                        {/* Team 2 */}
                        <div className="flex items-center gap-2.5 flex-1 justify-start">
                          <div className="w-7 h-7 rounded bg-black/40 border border-white/10 overflow-hidden flex-shrink-0 p-0.5">
                            <img
                              src={matchup.team2Logo}
                              alt={matchup.team2Name}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/team/default.png";
                              }}
                            />
                          </div>
                          <span
                            className={`font-black text-sm tracking-wide truncate ${
                              t2Won ? "text-white" : "text-gray-400"
                            }`}
                          >
                            {matchup.team2Name}
                          </span>
                        </div>
                      </div>

                      {/* Right: Date, Total Sets & Chevron (ANCHO FIJO A LA DERECHA) */}
                      <div className="w-[140px] flex-shrink-0 flex items-center justify-end gap-2">
                        {matchup.isFearless && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/35 text-[9px] font-black uppercase tracking-wider shrink-0"
                            title={L("Hard Fearless scrim (0 repeated brawlers across sets)", "ハードフィアレス（セット間でキャラ重複なし）")}
                          >
                            FL
                          </span>
                        )}
                        <div className="text-right">
                          <div className="text-[11px] font-bold text-gray-300">{matchup.date}</div>
                          <div className="text-[10px] text-gray-400 font-bold">
                            {matchup.sets.length} {L("sets", "セット")}
                          </div>
                        </div>
                        <div className="p-1 rounded border border-white/10 bg-black/30 text-gray-400">
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </div>
                      </div>
                    </div>

                    {/* EXPANDED SETS: BO3 ROWS DESIGN (MINIREDONDEADO) */}
                    {isExpanded && (
                      <div className="border-t border-white/10 bg-black/30 p-3.5 space-y-2">
                        <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2 mb-1.5">
                          {L("Sets Breakdown (Map · Picks & Bans · BO3 Result)", "セット詳細（マップ・ピック＆BAN・BO3結果）")}
                        </div>

                        <div className="space-y-2">
                          {matchup.sets.map((set, setIdx) => {
                            const setT1Won = set.winner === 1;
                            const setT2Won = set.winner === 2;

                            const displayGame = set.games[set.games.length - 1] || set.games[0];
                            const t1Picks = displayGame?.t1Picks || [];
                            const t2Picks = displayGame?.t2Picks || [];

                            return (
                              <div
                                key={set.setId || setIdx}
                                className="border border-white/10 rounded-lg bg-[#0c1017]/90 p-2.5 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm hover:border-white/20 transition-colors"
                              >
                                {/* LEFT: Map info */}
                                <div className="flex items-center gap-2.5 min-w-[180px]">
                                  <span className="text-[11px] font-black text-gray-400 w-4">
                                    #{setIdx + 1}
                                  </span>
                                  <div className="w-7 h-7 rounded overflow-hidden border border-white/10 flex-shrink-0 bg-black">
                                    <img
                                      src={getMapImageUrl(set.map, set.mapId)}
                                      alt={set.map}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                  <div>
                                    <div className="font-black text-white text-xs">{set.map}</div>
                                    <div className="text-[10px] text-gray-400 capitalize">
                                      {set.mode}
                                    </div>
                                  </div>
                                </div>

                                {/* CENTER: TEAM 1 PICKS/BANS - SCORE (2 [check] - [cross] 0) - TEAM 2 PICKS/BANS */}
                                <div className="flex items-center justify-center gap-6 flex-1">
                                  {/* Team 1 Picks + Ban underneath */}
                                  <div className="flex items-center gap-2">
                                    {t1Picks.map((p, pIdx) => (
                                      <PlayerPickAndBan key={pIdx} pick={p} />
                                    ))}
                                  </div>

                                  {/* SET SCORE (BO3) */}
                                  <div className="flex items-center gap-3 px-3.5 py-1.5 bg-black/70 rounded-lg border border-white/10">
                                    <span
                                      className={`text-base font-black ${
                                        setT1Won
                                          ? "text-green-400"
                                          : setT2Won
                                          ? "text-red-400"
                                          : "text-white"
                                      }`}
                                    >
                                      {set.scoreT1}
                                    </span>
                                    {setT1Won ? (
                                      <CheckCircle2 className="w-4 h-4 text-green-400" />
                                    ) : setT2Won ? (
                                      <XCircle className="w-4 h-4 text-red-400" />
                                    ) : (
                                      <span className="text-gray-400">-</span>
                                    )}

                                    <span className="text-gray-400 font-black mx-1">-</span>

                                    {setT2Won ? (
                                      <CheckCircle2 className="w-4 h-4 text-green-400" />
                                    ) : setT1Won ? (
                                      <XCircle className="w-4 h-4 text-red-400" />
                                    ) : (
                                      <span className="text-gray-400">-</span>
                                    )}
                                    <span
                                      className={`text-base font-black ${
                                        setT2Won
                                          ? "text-green-400"
                                          : setT1Won
                                          ? "text-red-400"
                                          : "text-white"
                                      }`}
                                    >
                                      {set.scoreT2}
                                    </span>
                                  </div>

                                  {/* Team 2 Picks + Ban underneath */}
                                  <div className="flex items-center gap-2">
                                    {t2Picks.map((p, pIdx) => (
                                      <PlayerPickAndBan key={pIdx} pick={p} />
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
