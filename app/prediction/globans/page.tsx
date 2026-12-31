"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "@/lib/i18n";
import { createPortal } from "react-dom";
import {
  MapPin,
  Users,
  Activity,
  Loader2,
  ChevronDown,
  Search,
  Check,
  X as XIcon,
  Calendar,
  SlidersHorizontal,
  ShieldAlert,
} from "lucide-react";

/**
 * Custom Ban Icon: icono vectorial limpio, fino y monocromático (sin emojis ni fondos rojizos).
 * Usa currentColor para heredar el color del texto o clases utilitarias.
 */
function CustomBanIcon({ className = "w-4 h-4 text-gray-400" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
    </svg>
  );
}
import { Team, getAllTeams, REGIONS } from "@/lib/teams";
import type { Map as MapType } from "@/types/brawlers";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";
import TeamSelector from "@/components/analytics/TeamSelector";
import TimeRangeControl, { TimeRangeValue } from "@/components/analytics/TimeRangeControl";
import {
  calculateGlobansPrediction,
  GlobansPredictionResult,
} from "@/lib/analytics/globansPrediction";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";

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

/**
 * CompactSingleMapSlot:
 * Selector pequeño con buscador y previsualización de imagen debajo.
 * Respeta los mapas ocultos de settings (solo mapas 'Comp' si están configurados en settings).
 */
function CompactSingleMapSlot({
  label,
  maps,
  selectedMap,
  onSelectMap,
}: {
  label: string;
  maps: MapType[];
  selectedMap: MapType | null;
  onSelectMap: (map: MapType | null) => void;
}) {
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
    if (!searchTerm.trim()) return maps;
    const q = searchTerm.toLowerCase();
    return maps.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.mode && m.mode.toLowerCase().includes(q))
    );
  }, [maps, searchTerm]);

  return (
    <div className="flex flex-col gap-1 w-full">
      {/* Botón selector con buscador desplegable */}
      <div className="relative w-full">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
          className={`flex items-center justify-between w-full h-8 px-2 rounded-lg border text-left transition-all ${
            selectedMap
              ? "bg-[#0c1017] border-primary/50 text-white"
              : "bg-black/40 border-white/10 text-gray-400 hover:border-white/20"
          }`}
        >
          <div className="flex items-center gap-1.5 truncate">
            <span className="text-[9px] font-black uppercase tracking-wider text-primary/80 shrink-0">
              {label}:
            </span>
            <span className="text-[11px] font-bold truncate">
              {selectedMap ? selectedMap.name : "All Maps"}
            </span>
          </div>
          <ChevronDown
            className={`w-3 h-3 text-gray-400 shrink-0 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>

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
              <div className="mt-1.5 rounded-xl bg-[#0d1117] border border-white/10 shadow-2xl overflow-hidden">
                <div className="p-2 border-b border-white/10 bg-gray-900/90 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-gray-400 ml-1 shrink-0" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search map..."
                    className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
                    autoFocus
                  />
                  {selectedMap && (
                    <button
                      onClick={() => {
                        onSelectMap(null);
                        setIsOpen(false);
                      }}
                      className="text-[10px] text-gray-400 hover:text-white px-1.5 py-0.5 rounded bg-white/5 shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="max-h-56 overflow-y-auto p-1 space-y-0.5 custom-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMap(null);
                      setIsOpen(false);
                    }}
                    className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      !selectedMap
                        ? "bg-primary/20 text-primary border border-primary/30"
                        : "text-gray-400 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded overflow-hidden bg-black shrink-0 border border-white/10">
                        <img
                          src="/maps/all.png"
                          alt="All Maps"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = "/maps/all.png";
                          }}
                        />
                      </div>
                      <span>All Maps</span>
                    </div>
                    {!selectedMap && <Check className="w-3.5 h-3.5 text-primary ml-1" />}
                  </button>

                  {filtered.map((map) => {
                    const isSelected = selectedMap?.id === map.id;
                    return (
                      <button
                        key={map.id || map.name}
                        type="button"
                        onClick={() => {
                          onSelectMap(map);
                          setIsOpen(false);
                        }}
                        className={`flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          isSelected
                            ? "bg-primary/20 text-primary border border-primary/30"
                            : "text-gray-300 hover:bg-white/5 hover:text-white"
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <div className="w-5 h-5 rounded overflow-hidden bg-black shrink-0 border border-white/10">
                            <img
                              src={map.imageUrl || `/maps/${map.id}.png`}
                              alt={map.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/maps/all.png";
                              }}
                            />
                          </div>
                          <span className="truncate">{map.name}</span>
                          {map.mode && (
                            <span className="text-[9px] text-gray-500 uppercase">
                              ({map.mode})
                            </span>
                          )}
                        </div>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-primary ml-1 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>,
            portalRootRef.current
          )}
      </div>

      {/* Imagen del mapa debajo (previsualización compacta) */}
      <div className="relative w-full h-14 rounded-lg overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shadow-inner group">
        {selectedMap ? (
          <>
            <img
              src={selectedMap.imageUrl || `/maps/${selectedMap.id}.png`}
              alt={selectedMap.name}
              className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform"
              onError={(e) => {
                (e.target as HTMLImageElement).src = "/maps/all.png";
              }}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-1.5 py-0.5 flex items-center justify-between">
              <span className="text-[9px] font-bold text-white truncate max-w-[80%]">
                {selectedMap.name}
              </span>
              <button
                type="button"
                onClick={() => onSelectMap(null)}
                className="text-gray-400 hover:text-white"
                title="Clear map"
              >
                <XIcon className="w-2.5 h-2.5" />
              </button>
            </div>
          </>
        ) : (
          <div className="relative w-full h-full">
            <img
              src="/maps/all.png"
              alt="All Maps"
              className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform"
              onError={(e) => {
                (e.target as HTMLImageElement).src = "/maps/all.png";
              }}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-1.5 py-0.5 flex items-center justify-center">
              <span className="text-[9px] font-bold text-gray-300 truncate">
                All Maps
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function GlobansPredictPage() {
  const { t, L } = useTranslation();
  const [teams, setTeams] = useState<Team[]>([]);
  const [allMaps, setAllMaps] = useState<MapType[]>([]);

  // Filtro de mapas ocultos desde Settings (AnalyticsContext)
  const { hiddenMaps } = useAnalyticsFilters();

  const [localTeam, setLocalTeam] = useState<Team | null>(null);
  const [opponentTeam, setOpponentTeam] = useState<Team | null>(null);
  const [region, setRegion] = useState<string>("ALL");

  // Time range
  const [timeRange, setTimeRange] = useState<TimeRangeValue>({
    mode: "days",
    days: "30",
    startDate: "",
    endDate: "",
  });

  // 5 slots de mapas
  const [mapSlots, setMapSlots] = useState<(MapType | null)[]>([
    null,
    null,
    null,
    null,
    null,
  ]);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isCalculating, setIsCalculating] = useState(false);
  const [results, setResults] = useState<GlobansPredictionResult[]>([]);

  useEffect(() => {
    async function init() {
      const loadedTeams = getAllTeams();
      const availableMaps = await getAvailableMaps();
      setTeams(loadedTeams);
      setAllMaps(availableMaps);

      const saved = loadDashboardState<{
        localTeamName: string | null;
        opponentTeamName: string | null;
        region: string;
        timeRange: TimeRangeValue;
        mapSlotIds: (number | null)[];
        results: GlobansPredictionResult[];
      }>("globans");

      if (saved) {
        if (saved.localTeamName) {
          setLocalTeam(loadedTeams.find((t) => t.name === saved.localTeamName) || null);
        }
        if (saved.opponentTeamName) {
          setOpponentTeam(loadedTeams.find((t) => t.name === saved.opponentTeamName) || null);
        }
        if (saved.region) setRegion(saved.region);
        if (saved.timeRange) setTimeRange(saved.timeRange);
        if (Array.isArray(saved.mapSlotIds)) {
          setMapSlots(
            saved.mapSlotIds
              .slice(0, 5)
              .map((id) => (id !== null ? availableMaps.find((m) => m.id === id) || null : null))
          );
        }
        if (Array.isArray(saved.results)) setResults(saved.results);
      }

      setIsInitializing(false);
    }
    init();
  }, []);

  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("globans", {
      localTeamName: localTeam?.name ?? null,
      opponentTeamName: opponentTeam?.name ?? null,
      region,
      timeRange,
      mapSlotIds: mapSlots.map((m) => m?.id ?? null),
      results,
    });
  }, [isInitializing, localTeam, opponentTeam, region, timeRange, mapSlots, results]);

  // Mapas visibles según la configuración de ajustes (por ejemplo Comp = mapas no ocultos)
  const availableCompMaps = useMemo(() => {
    return allMaps.filter((m) => {
      if (m.name.toLowerCase().trim() === "all") return false;
      return !hiddenMaps.includes(m.id.toString());
    });
  }, [allMaps, hiddenMaps]);

  const handleSelectSlot = (slotIndex: number, map: MapType | null) => {
    setMapSlots((prev) => {
      const copy = [...prev];
      copy[slotIndex] = map;
      return copy;
    });
  };

  const handleCalculate = async () => {
    if (!localTeam || !opponentTeam) return;
    setIsCalculating(true);

    try {
      const timeParams = {
        days: timeRange.mode === "days" ? parseInt(timeRange.days, 10) : undefined,
        startDate: timeRange.startDate || undefined,
        endDate: timeRange.endDate || undefined,
      };

      // Si se han seleccionado 1, 2, 3 o 4 mapas, se pasan esos; si ninguno está seleccionado, se evalúa con All Maps
      const selectedNames = mapSlots
        .filter((m): m is MapType => m !== null)
        .map((m) => m.name);

      const res = await calculateGlobansPrediction(
        localTeam,
        opponentTeam,
        region,
        selectedNames,
        timeParams
      );
      setResults(res);
    } catch (err) {
      console.error("Failed to calculate predictions", err);
    } finally {
      setIsCalculating(false);
    }
  };

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-500">
      {/* ============================================================ */}
      {/* 1. HEADER                                                    */}
      {/* ============================================================ */}
      <div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
          <span className="text-primary">{t("globans.title")}</span> {t("globans.titleSuffix")}
        </h1>
        <p className="text-xs text-gray-400 mt-0.5">
          {t("globans.subtitle")}
        </p>
      </div>

      {/* ============================================================ */}
      {/* 2. MAIN LAYOUT: FILTERS CONSOLE (LEFT) | BANS SUGGESTIONS (RIGHT) */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] xl:grid-cols-[480px_1fr] gap-5 items-start">
        {/* ============ LEFT COLUMN: FILTERS CONSOLE ============ */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-5 shadow-xl space-y-5">
          <div className="border-b border-white/10 pb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CustomBanIcon className="w-4 h-4 text-white/70" />
              <span className="text-xs font-black uppercase tracking-wider text-white">
                {t("globans.filters")}
              </span>
            </div>
            <span className="text-[10px] text-gray-400 font-bold">{t("globans.parameters")}</span>
          </div>

          {/* 1. TIME RANGE (MISMO BORDE QUE REGION DATA CON SOPORTE CUSTOM RANGE) */}
          <div className="space-y-2">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {t("globans.timeRange")}
            </span>
            <div className="space-y-2">
              <div className="flex rounded-xl p-1.5 border border-white/10 shadow-inner bg-black/40 items-center justify-between gap-1">
                {[
                  { label: "7D", value: "7" },
                  { label: "30D", value: "30" },
                  { label: "ALL", value: "0" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setTimeRange({
                        ...timeRange,
                        mode: "days",
                        days: opt.value,
                      });
                    }}
                    className={`flex-1 py-1.5 text-[10px] font-black rounded-lg transition-all ${
                      timeRange.mode === "days" && timeRange.days === opt.value
                        ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <button
                  onClick={() =>
                    setTimeRange({
                      ...timeRange,
                      mode: timeRange.mode === "custom" ? "days" : "custom",
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center justify-center ${
                    timeRange.mode === "custom"
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                      : "text-gray-400 hover:text-white"
                  }`}
                  title={L("Custom Date Range", "カスタム期間")}
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
              </div>

              {timeRange.mode === "custom" && (
                <div className="flex items-center justify-between rounded-xl p-2 border border-white/10 shadow-inner bg-black/40 animate-in fade-in duration-300">
                  <div className="flex items-center justify-between w-full px-1 gap-2">
                    <input
                      type="date"
                      value={timeRange.startDate}
                      onChange={(e) =>
                        setTimeRange({ ...timeRange, startDate: e.target.value })
                      }
                      className="text-[10px] text-white font-black focus:outline-none [color-scheme:dark] w-24 bg-transparent"
                    />
                    <span className="text-[10px] font-black text-gray-500">
                      {t("common.to")}
                    </span>
                    <input
                      type="date"
                      value={timeRange.endDate}
                      onChange={(e) =>
                        setTimeRange({ ...timeRange, endDate: e.target.value })
                      }
                      className="text-[10px] text-white font-black focus:outline-none [color-scheme:dark] w-24 bg-transparent"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2. REGION DATA */}
          <div className="space-y-2">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {L("Region Data", "リージョンデータ")}
            </span>
            <div className="flex rounded-xl p-1.5 border border-white/10 shadow-inner bg-black/40 flex-wrap">
              {REGIONS.map((r) => (
                <button
                  key={r}
                  onClick={() => setRegion(r)}
                  className={`flex-1 min-w-[54px] py-1.5 text-[10px] font-black rounded-lg transition-all ${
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

          {/* 3. TEAM LOCAL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-primary" />
                {L("Team Local", "自チーム")}
              </span>
              {localTeam && (
                <button
                  onClick={() => setLocalTeam(null)}
                  className="text-[10px] text-primary hover:underline font-bold"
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

          {/* 4. TEAM OPONENT */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-red-400" />
                {L("Team Opponent", "相手チーム")}
              </span>
              {opponentTeam && (
                <button
                  onClick={() => setOpponentTeam(null)}
                  className="text-[10px] text-red-400 hover:underline font-bold"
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

          {/* 5. 5 MAP SELECTORS (Pick 1, Pick 2 arriba | Pick 3, Pick 4, Pick 5 abajo) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-green-400" />
                {L("Draft Maps (Pick 1 - 5)", "対象マップ（Pick 1〜5）")}
              </span>
              {mapSlots.some((m) => m !== null) && (
                <button
                  onClick={() => setMapSlots([null, null, null, null, null])}
                  className="text-[10px] text-primary hover:underline font-bold"
                >
                  {L("Reset Maps", "マップをリセット")}
                </button>
              )}
            </div>

            <div className="space-y-2">
              {/* Fila 1: Pick 1 & Pick 2 */}
              <div className="grid grid-cols-2 gap-2.5">
                <CompactSingleMapSlot
                  label="Pick 1"
                  maps={availableCompMaps}
                  selectedMap={mapSlots[0]}
                  onSelectMap={(m) => handleSelectSlot(0, m)}
                />
                <CompactSingleMapSlot
                  label="Pick 2"
                  maps={availableCompMaps}
                  selectedMap={mapSlots[1]}
                  onSelectMap={(m) => handleSelectSlot(1, m)}
                />
              </div>

              {/* Fila 2: Pick 3, Pick 4 & Pick 5 */}
              <div className="grid grid-cols-3 gap-2">
                <CompactSingleMapSlot
                  label="Pick 3"
                  maps={availableCompMaps}
                  selectedMap={mapSlots[2]}
                  onSelectMap={(m) => handleSelectSlot(2, m)}
                />
                <CompactSingleMapSlot
                  label="Pick 4"
                  maps={availableCompMaps}
                  selectedMap={mapSlots[3]}
                  onSelectMap={(m) => handleSelectSlot(3, m)}
                />
                <CompactSingleMapSlot
                  label="Pick 5"
                  maps={availableCompMaps}
                  selectedMap={mapSlots[4]}
                  onSelectMap={(m) => handleSelectSlot(4, m)}
                />
              </div>
            </div>
          </div>

          {/* 6. ANALYZE BANS BUTTON (DEBAJO DE LOS MAPAS, COLOR DE TEMA, TEXTO MÁS GRANDE) */}
          <div className="pt-2 flex justify-center">
            <button
              onClick={handleCalculate}
              disabled={!localTeam || !opponentTeam || isCalculating}
              className="w-full max-w-[320px] h-11 px-5 rounded-xl bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] disabled:opacity-40 disabled:cursor-not-allowed font-black text-sm uppercase tracking-wide transition-all shadow-lg shadow-primary/25 active:scale-95 flex items-center justify-center gap-2.5"
              title={
                !localTeam || !opponentTeam
                  ? L("Select both Local and Opponent teams first", "先に自チームと相手チームの両方を選択してください")
                  : L("Calculate Global Bans Prediction", "グローバルBANを予測する")
              }
            >
              {isCalculating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <SlidersHorizontal className="w-4 h-4" />
              )}
              <span>{isCalculating ? L("Analyzing...", "分析中...") : L("Analyze Bans", "BANを分析")}</span>
            </button>
          </div>
        </div>

        {/* ============ RIGHT COLUMN: BANS SUGGESTIONS (RANK 1 - 9) ============ */}
        <div className="space-y-2.5 w-full">
          {/* Header of suggestions con más aire (Foto 2) */}
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl px-4 py-3 shadow-xl flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CustomBanIcon className="w-4 h-4 text-white/70 shrink-0" />
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                {L("Ban Suggestions (Rank 1 - 12)", "おすすめBAN候補（1位〜12位）")}
              </h2>
            </div>
          </div>

          {/* LIST OF BANS (TOP 12) */}
          {results.length > 0 ? (
            <div className="space-y-2">
              {results.slice(0, 12).map((res, idx) => {
                const isTop1 = idx === 0;
                const isTop2 = idx === 1;

                return (
                  <div
                    key={res.brawlerId}
                    className={`relative overflow-hidden rounded-xl border px-3.5 py-2.5 shadow-md backdrop-blur-xl transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                      isTop1 || isTop2
                        ? "bg-[#0c1017]/90 border-red-500/40 shadow-red-500/10"
                        : "bg-[#0c1017]/70 border-white/10 hover:border-white/20"
                    }`}
                  >
                    {/* LEFT / CENTER: BRAWLER AVATAR + TITLE + SUBTITLE */}
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      {/* Brawler Avatar */}
                      <div
                        className={`w-10 h-10 md:w-11 md:h-11 rounded-lg overflow-hidden shrink-0 flex items-center justify-center p-0.5 border shadow-inner ${
                          isTop1 || isTop2
                            ? "bg-red-950/40 border-red-500/50"
                            : "bg-black/50 border-white/10"
                        }`}
                      >
                        <BrawlerImage
                          id={res.brawlerId}
                          name={res.brawlerName}
                          className="w-full h-full object-contain drop-shadow"
                        />
                      </div>

                      {/* Text info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[9px] font-black uppercase tracking-widest ${
                              isTop1 || isTop2 ? "text-red-400" : "text-gray-400"
                            }`}
                          >
                            {L(`PREDICTED BAN #${idx + 1}`, `BAN予測 #${idx + 1}`)}
                          </span>
                          {(isTop1 || isTop2) && (
                            <span className="px-1.5 py-0.2 rounded text-[8px] font-black bg-red-500/20 text-red-300 border border-red-500/30 uppercase">
                              {L("Primary", "最有力")}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base md:text-lg font-black text-white uppercase tracking-tight truncate leading-tight mt-0.5">
                          {res.brawlerName}
                        </h3>
                        <p className="text-[10.5px] text-gray-400 truncate mt-0.5">
                          {res.reason}
                        </p>
                      </div>
                    </div>

                    {/* RIGHT: 4 METRICS AT THE SAME HEIGHT (HORIZONTALLY ALIGNED) */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 shrink-0 md:min-w-[460px] lg:min-w-[500px]">
                      {/* 1. Local Team Pick Rate */}
                      <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/10 text-left">
                        <div
                          className="text-[8px] text-gray-400 font-bold uppercase tracking-wider truncate"
                          title={`${localTeam?.name || "Local"} Pick Rate`}
                        >
                          {localTeam ? L(`${localTeam.name} Pick Rate`, `${localTeam.name} ピック率`) : L("Local Pick Rate", "自チームピック率")}
                        </div>
                        <div className="text-xs md:text-sm font-black text-yellow-400 mt-0.5">
                          {res.localPickRate.toFixed(1)}%
                        </div>
                      </div>

                      {/* 2. Opponent Team Pick Rate */}
                      <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/10 text-left">
                        <div
                          className="text-[8px] text-gray-400 font-bold uppercase tracking-wider truncate"
                          title={`${opponentTeam?.name || "Opponent"} Pick Rate`}
                        >
                          {opponentTeam ? L(`${opponentTeam.name} Pick Rate`, `${opponentTeam.name} ピック率`) : L("Opponent Pick Rate", "相手ピック率")}
                        </div>
                        <div className="text-xs md:text-sm font-black text-red-400 mt-0.5">
                          {(res.opponentOwnPickRate || 0).toFixed(1)}%
                        </div>
                      </div>

                      {/* 3. Faced by Opponent */}
                      <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/10 text-left">
                        <div
                          className="text-[8px] text-gray-400 font-bold uppercase tracking-wider truncate"
                          title={`Faced by ${opponentTeam?.name || "Opponent"}`}
                        >
                          {opponentTeam ? L(`Faced by ${opponentTeam.name}`, `${opponentTeam.name} 対面率`) : L("Faced by Opponent", "相手対面率")}
                        </div>
                        <div className="text-xs md:text-sm font-black text-red-400 mt-0.5">
                          {res.opponentAgainstPickRate.toFixed(1)}%
                        </div>
                      </div>

                      {/* 4. Region Meta Pick */}
                      <div className="bg-black/40 rounded-lg px-2.5 py-1.5 border border-white/10 text-left">
                        <div className="text-[8px] text-gray-400 font-bold uppercase tracking-wider truncate">
                          {L("Region Meta Pick", "リージョン採用率")}
                        </div>
                        <div className="text-xs md:text-sm font-black text-primary mt-0.5">
                          {res.regionPickRate.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : isCalculating ? (
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 mx-auto animate-spin text-red-500" />
              <p className="text-sm font-bold text-white">{L("Analyzing Bans & Meta...", "BANとメタを分析中...")}</p>
              <p className="text-xs text-gray-400">
                {L(
                  "Evaluating pick frequencies, opponent history and regional statistics",
                  "ピック頻度・相手の対戦履歴・リージョン統計を解析しています"
                )}
              </p>
            </div>
          ) : (
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-16 text-center space-y-3 shadow-xl">
              <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-2">
                <CustomBanIcon className="w-7 h-7 text-white/50" />
              </div>
              <h3 className="text-base font-black text-white uppercase tracking-wider">
                {L("Ready to Predict Global Bans", "グローバルBAN予測の準備完了")}
              </h3>
              <p className="text-xs text-gray-400 max-w-md mx-auto">
                {L(
                  "Select your team, the opponent team, and optionally 1 to 5 draft maps, then click Analyze Bans to see the top 12 recommended bans.",
                  "自チーム・相手チーム（任意でマップ1〜5つ）を選択し、「BANを分析」をクリックすると上位12体のBAN予測が表示されます。"
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
