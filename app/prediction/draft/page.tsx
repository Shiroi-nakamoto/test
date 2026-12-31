// app/prediction/draft/page.tsx
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "@/lib/i18n";
import { createPortal } from "react-dom";
import {
  Users,
  MapPin,
  Loader2,
  ChevronDown,
  Search,
  Check,
  X as XIcon,
  Calendar,
  RefreshCw,
  SlidersHorizontal,
  Plus,
  Swords,
  Shield,
  TrendingUp,
  Flame,
  Layers,
} from "lucide-react";
import { Team, getAllTeams, REGIONS } from "@/lib/teams";
import { getAllBrawlers, SimpleBrawler } from "@/lib/brawlers";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import { useAnalyticsFilters } from "@/context/AnalyticsContext";
import type { Map as MapType } from "@/types/brawlers";
import TeamSelector from "@/components/analytics/TeamSelector";
import BrawlerSelectModal from "@/components/analytics/BrawlerSelectModal";
import { TimeRangeValue } from "@/components/analytics/TimeRangeControl";
import {
  analyzeDraftState,
  DraftAnalysisResult,
  DraftPhase,
  DraftSide,
  FearlessMode,
  DraftRecommendation,
  RecommendationTag,
  getPickOrderNumbers,
} from "@/lib/analytics/draftAssistant";
import { loadDashboardState, saveDashboardState } from "@/lib/dashboardState";

interface FearlessSetDraft {
  id: string;
  map: MapType | null;
  draftSide: DraftSide;
  phase: DraftPhase;
  localBans: (number | null)[];
  enemyBans: (number | null)[];
  localPicks: (number | null)[];
  enemyPicks: (number | null)[];
  saved: boolean;
}

const MODE_ICON_URLS: Record<string, string> = {
  gemgrab: "https://cdn.brawlify.com/game-modes/regular/48000000.png",
  brawlball: "https://cdn.brawlify.com/game-modes/regular/48000005.png",
  heist: "https://cdn.brawlify.com/game-modes/regular/48000002.png",
  bounty: "https://cdn.brawlify.com/game-modes/regular/48000003.png",
  hotzone: "https://cdn.brawlify.com/game-modes/regular/48000017.png",
  knockout: "https://cdn.brawlify.com/game-modes/regular/48000020.png",
};

function getModeIconUrl(mode?: string): string | null {
  if (!mode) return null;
  const key = mode.toLowerCase().replace(/[^a-z]/g, "");
  return MODE_ICON_URLS[key] || null;
}

function createEmptySetDraft(map: MapType | null = null, side: DraftSide = "FP"): FearlessSetDraft {
  return {
    id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    map,
    draftSide: side,
    phase: "picks",
    localBans: [null, null, null],
    enemyBans: [null, null, null],
    localPicks: [null, null, null],
    enemyPicks: [null, null, null],
    saved: false,
  };
}

/**
 * Icono vectorial limpio y monocromático de Ban (mismo diseño que Global Bans Predict).
 */
function CustomBanIcon({
  className = "w-4 h-4 text-white/70",
}: {
  className?: string;
}) {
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
 * Selector compacto de Mapa con buscador y preview debajo (igual que Global Bans Predict),
 * respetando los mapas configurados en Settings (Comp).
 */
function CompactMapPicker({
  maps,
  selectedMap,
  onSelectMap,
}: {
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
    <div className="flex flex-col gap-1.5 w-full">
      <div className="relative w-full">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
          className={`flex items-center justify-between w-full h-9 px-3 rounded-xl border text-left transition-all ${
            selectedMap
              ? "bg-[#0c1017] border-white/15 text-white hover:border-white/25"
              : "bg-black/40 border-white/10 text-gray-400 hover:border-white/20"
          }`}
        >
          <div className="flex items-center gap-2 truncate">
            <span className="text-xs font-bold truncate">
              {selectedMap ? selectedMap.name : "All Maps"}
            </span>
            {selectedMap?.mode && (
              <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 px-1.5 py-0.5 rounded bg-white/5 shrink-0">
                {selectedMap.mode}
              </span>
            )}
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 text-gray-400 shrink-0 transition-transform ${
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
                    placeholder="Search map or mode..."
                    className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
                    autoFocus
                  />
                </div>

                <div className="max-h-60 overflow-y-auto p-1 space-y-0.5 custom-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMap(null);
                      setIsOpen(false);
                      setSearchTerm("");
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
                        />
                      </div>
                      <span>All Maps</span>
                    </div>
                    {!selectedMap && (
                      <Check className="w-3.5 h-3.5 text-primary ml-1" />
                    )}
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
                          setSearchTerm("");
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
                                (e.target as HTMLImageElement).src =
                                  "/maps/all.png";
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

      {/* Preview compacta del mapa */}
      <div className="relative w-full h-12 rounded-xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shadow-inner group">
        <img
          src={
            selectedMap
              ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
              : "/maps/all.png"
          }
          alt={selectedMap ? selectedMap.name : "All Maps"}
          className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform"
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/maps/all.png";
          }}
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2.5 py-1 flex items-center justify-between">
          <span className="text-[10px] font-black text-white uppercase tracking-wider truncate">
            {selectedMap ? selectedMap.name : "All Maps"}
          </span>
          {selectedMap?.mode && (
            <span className="text-[9px] font-bold text-primary uppercase">
              {selectedMap.mode}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function getTagBadgeStyle(tag: RecommendationTag): string {
  switch (tag) {
    case "BAN UNLOCKED":
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
    case "LAST PICK COUNTER":
    case "HARD COUNTER":
      return "bg-red-500/20 text-red-300 border-red-500/30";
    case "SAFE FP":
      return "bg-sky-500/20 text-sky-300 border-sky-500/30";
    case "TRIO COMP":
      return "bg-purple-500/20 text-purple-300 border-purple-500/30";
    case "DENY PICK":
    case "DENY FP":
      return "bg-amber-500/20 text-amber-300 border-amber-500/30";
    case "TARGET BAN":
    case "META MUST-BAN":
    case "ANTI-LOCAL":
      return "bg-red-500/20 text-red-300 border-red-500/30";
    case "RISING META":
      return "bg-primary/20 text-primary border-primary/30";
    case "HIGH RISK":
      return "bg-orange-500/20 text-orange-300 border-orange-500/30";
    default:
      return "bg-white/10 text-gray-300 border-white/15";
  }
}

export default function DraftAssistantPage() {
  const { t, L } = useTranslation();
  const { hiddenMaps } = useAnalyticsFilters();

  // Reference Data
  const [teams, setTeams] = useState<Team[]>([]);
  const [allMaps, setAllMaps] = useState<MapType[]>([]);
  const [allBrawlers, setAllBrawlers] = useState<SimpleBrawler[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);

  // Console Parameters (Default 7D as requested for daily fresh meta)
  const [localTeam, setLocalTeam] = useState<Team | null>(null);
  const [opponentTeam, setOpponentTeam] = useState<Team | null>(null);
  const [region, setRegion] = useState<string>("ALL");
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null);
  const [draftSide, setDraftSide] = useState<DraftSide>("FP");
  const [phase, setPhase] = useState<DraftPhase>("picks");
  const [viewMode, setViewMode] = useState<"local" | "enemy">("local");

  const [timeRange, setTimeRange] = useState<TimeRangeValue>({
    mode: "days",
    days: "7",
    startDate: new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
  });

  // Draft Board State
  const [globalBans, setGlobalBans] = useState<(number | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [localBans, setLocalBans] = useState<(number | null)[]>([
    null,
    null,
    null,
  ]);
  const [enemyBans, setEnemyBans] = useState<(number | null)[]>([
    null,
    null,
    null,
  ]);
  const [localPicks, setLocalPicks] = useState<(number | null)[]>([
    null,
    null,
    null,
  ]);
  const [enemyPicks, setEnemyPicks] = useState<(number | null)[]>([
    null,
    null,
    null,
  ]);

  // Fearless Draft Series State (up to 5 maps)
  const [fearlessMode, setFearlessMode] = useState<FearlessMode>("off");
  const [seriesSets, setSeriesSets] = useState<FearlessSetDraft[]>([]);
  const [activeSetIndex, setActiveSetIndex] = useState<number>(0);
  const isSwitchingSetRef = useRef<boolean>(false);

  // Analysis Output
  const [analysis, setAnalysis] = useState<DraftAnalysisResult | null>(null);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);

  // Modal State
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    targetType: "localBan" | "globalBan" | "enemyBan" | "localPick" | "enemyPick";
    index: number;
    title: string;
    currentSelectedId: number | null;
  }>({
    isOpen: false,
    targetType: "localPick",
    index: 0,
    title: "",
    currentSelectedId: null,
  });

  // Respect Competitive Maps setting from Settings (hiddenMaps stores map.id strings)
  const availableCompMaps = useMemo(() => {
    return allMaps.filter((m) => !hiddenMaps.includes(m.id.toString()));
  }, [allMaps, hiddenMaps]);

  // If the selected map is hidden by Settings once loaded, switch to first visible map
  useEffect(() => {
    if (
      selectedMap &&
      availableCompMaps.length > 0 &&
      hiddenMaps.includes(selectedMap.id.toString())
    ) {
      setSelectedMap(availableCompMaps[0]);
    }
  }, [hiddenMaps, availableCompMaps, selectedMap]);

  // Init (restore persisted state if active within inactivity TTL)
  useEffect(() => {
    async function init() {
      try {
        const [loadedTeams, loadedMaps] = await Promise.all([
          getAllTeams(),
          getAvailableMaps(),
        ]);
        const brawlers = getAllBrawlers();
        setTeams(loadedTeams);
        setAllMaps(loadedMaps);
        setAllBrawlers(brawlers);

        const saved = loadDashboardState<{
          localTeamName: string | null;
          opponentTeamName: string | null;
          region: string;
          selectedMapId: number | null;
          draftSide: DraftSide;
          phase: DraftPhase;
          viewMode: "local" | "enemy";
          timeRange: TimeRangeValue;
          globalBans: (number | null)[];
          localBans: (number | null)[];
          enemyBans: (number | null)[];
          localPicks: (number | null)[];
          enemyPicks: (number | null)[];
          fearlessMode: FearlessMode;
          seriesSets: Array<{
            id: string;
            mapId: number | null;
            draftSide: DraftSide;
            phase: DraftPhase;
            localBans: (number | null)[];
            enemyBans: (number | null)[];
            localPicks: (number | null)[];
            enemyPicks: (number | null)[];
            saved: boolean;
          }>;
          activeSetIndex: number;
        }>("draft");

        if (saved) {
          isSwitchingSetRef.current = true;
          const foundLocal = saved.localTeamName
            ? loadedTeams.find((t) => t.name === saved.localTeamName) || null
            : null;
          const foundOpp = saved.opponentTeamName
            ? loadedTeams.find((t) => t.name === saved.opponentTeamName) || null
            : null;
          setLocalTeam(foundLocal);
          setOpponentTeam(foundOpp);
          if (saved.region) setRegion(saved.region);
          const foundMap =
            saved.selectedMapId !== null && saved.selectedMapId !== undefined
              ? loadedMaps.find((m) => m.id === saved.selectedMapId) || null
              : null;
          setSelectedMap(foundMap);
          if (saved.draftSide) setDraftSide(saved.draftSide);
          if (saved.phase) setPhase(saved.phase);
          if (saved.viewMode) setViewMode(saved.viewMode);
          if (saved.timeRange) setTimeRange(saved.timeRange);
          if (Array.isArray(saved.globalBans)) setGlobalBans(saved.globalBans);
          if (Array.isArray(saved.localBans)) setLocalBans(saved.localBans);
          if (Array.isArray(saved.enemyBans)) setEnemyBans(saved.enemyBans);
          if (Array.isArray(saved.localPicks)) setLocalPicks(saved.localPicks);
          if (Array.isArray(saved.enemyPicks)) setEnemyPicks(saved.enemyPicks);
          if (saved.fearlessMode) setFearlessMode(saved.fearlessMode);
          if (Array.isArray(saved.seriesSets) && saved.seriesSets.length > 0) {
            const restoredSets: FearlessSetDraft[] = saved.seriesSets.map((s) => ({
              id: s.id,
              map:
                s.mapId !== null && s.mapId !== undefined
                  ? loadedMaps.find((m) => m.id === s.mapId) || null
                  : null,
              draftSide: s.draftSide || "FP",
              phase: s.phase || "picks",
              localBans: s.localBans || [null, null, null],
              enemyBans: s.enemyBans || [null, null, null],
              localPicks: s.localPicks || [null, null, null],
              enemyPicks: s.enemyPicks || [null, null, null],
              saved: !!s.saved,
            }));
            setSeriesSets(restoredSets);
            setActiveSetIndex(
              Math.min(
                Math.max(0, saved.activeSetIndex || 0),
                restoredSets.length - 1
              )
            );
          }
          setTimeout(() => {
            isSwitchingSetRef.current = false;
          }, 0);
        } else {
          // Set sensible defaults
          const defLocal =
            loadedTeams.find(
              (t) =>
                t.name.toUpperCase() === "TH" ||
                t.name.toUpperCase() === "TEAM HERETICS"
            ) || loadedTeams[0];
          const defOpp =
            loadedTeams.find(
              (t) =>
                t.name.toUpperCase() === "TTM" ||
                t.name.toUpperCase() === "HMB" ||
                t.name.toUpperCase() === "SK"
            ) || loadedTeams[1];

          if (defLocal) setLocalTeam(defLocal);
          if (defOpp) setOpponentTeam(defOpp);

          if (loadedMaps.length > 0) {
            const compList = loadedMaps.filter(
              (m) => !hiddenMaps.includes(m.id.toString())
            );
            const firstMap =
              compList.find((m) => m.name.toLowerCase().includes("hard rock")) ||
              compList[0] ||
              loadedMaps[0];
            setSelectedMap(firstMap);
          }
        }
      } catch (e) {
        console.error("Error initializing Draft Assistant", e);
      } finally {
        setIsInitializing(false);
      }
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist Draft Assistant state automatically (auto-resets after inactivity TTL)
  useEffect(() => {
    if (isInitializing) return;
    saveDashboardState("draft", {
      localTeamName: localTeam?.name ?? null,
      opponentTeamName: opponentTeam?.name ?? null,
      region,
      selectedMapId: selectedMap?.id ?? null,
      draftSide,
      phase,
      viewMode,
      timeRange,
      globalBans,
      localBans,
      enemyBans,
      localPicks,
      enemyPicks,
      fearlessMode,
      seriesSets: seriesSets.map((s) => ({
        id: s.id,
        mapId: s.map?.id ?? null,
        draftSide: s.draftSide,
        phase: s.phase,
        localBans: s.localBans,
        enemyBans: s.enemyBans,
        localPicks: s.localPicks,
        enemyPicks: s.enemyPicks,
        saved: s.saved,
      })),
      activeSetIndex,
    });
  }, [
    isInitializing,
    localTeam,
    opponentTeam,
    region,
    selectedMap,
    draftSide,
    phase,
    viewMode,
    timeRange,
    globalBans,
    localBans,
    enemyBans,
    localPicks,
    enemyPicks,
    fearlessMode,
    seriesSets,
    activeSetIndex,
  ]);

  // Sync active draft board edits back into the active Fearless set automatically
  useEffect(() => {
    if (fearlessMode === "off" || isSwitchingSetRef.current) return;
    setSeriesSets((prev) => {
      if (prev.length === 0 || !prev[activeSetIndex]) return prev;
      const cur = prev[activeSetIndex];
      const next = [...prev];
      next[activeSetIndex] = {
        ...cur,
        map: selectedMap,
        draftSide,
        phase,
        localBans,
        enemyBans,
        localPicks,
        enemyPicks,
      };
      return next;
    });
  }, [
    fearlessMode,
    activeSetIndex,
    selectedMap,
    draftSide,
    phase,
    localBans,
    enemyBans,
    localPicks,
    enemyPicks,
  ]);

  // Compute burned brawlers from PRIOR sets (0 .. activeSetIndex - 1) & upcoming planned maps
  const { fearlessLocalBurned, fearlessEnemyBurned, upcomingMaps } = useMemo(() => {
    if (fearlessMode === "off" || seriesSets.length === 0) {
      return {
        fearlessLocalBurned: [] as number[],
        fearlessEnemyBurned: [] as number[],
        upcomingMaps: [] as Array<{ setNumber: number; mapName: string }>,
      };
    }

    const localBurn: number[] = [];
    const enemyBurn: number[] = [];
    for (let i = 0; i < activeSetIndex; i++) {
      const s = seriesSets[i];
      if (!s) continue;
      s.localPicks.forEach((id) => {
        if (id && id > 0 && !localBurn.includes(id)) localBurn.push(id);
      });
      s.enemyPicks.forEach((id) => {
        if (id && id > 0 && !enemyBurn.includes(id)) enemyBurn.push(id);
      });
    }

    const upcoming: Array<{ setNumber: number; mapName: string }> = [];
    for (let i = activeSetIndex + 1; i < seriesSets.length; i++) {
      const s = seriesSets[i];
      if (s?.map && s.map.name.toLowerCase() !== "all") {
        upcoming.push({ setNumber: i + 1, mapName: s.map.name });
      }
    }

    return {
      fearlessLocalBurned: localBurn,
      fearlessEnemyBurned: enemyBurn,
      upcomingMaps: upcoming,
    };
  }, [fearlessMode, seriesSets, activeSetIndex]);

  // Recompute whenever any filter, phase, side, fearless state, or draft slot changes
  // (Instant in-memory recalc for ban/pick/side/phase/fearless changes thanks to raw data cache!)
  useEffect(() => {
    if (isInitializing) return;
    let active = true;

    async function runAnalysis() {
      setIsCalculating(true);
      try {
        const timeParams =
          timeRange.mode === "custom"
            ? { startDate: timeRange.startDate, endDate: timeRange.endDate }
            : { days: Number(timeRange.days) };

        const res = await analyzeDraftState({
          localTeam,
          opponentTeam,
          region,
          mapName: selectedMap?.name || "all",
          dataSource: "all",
          draftSide,
          phase,
          timeParams,
          localBans,
          globalBans,
          enemyBans,
          localPicks,
          enemyPicks,
          fearlessMode,
          fearlessLocalBurned,
          fearlessEnemyBurned,
          upcomingMaps,
        });

        if (active) {
          setAnalysis(res);
        }
      } catch (err) {
        console.error("Draft analysis failed", err);
      } finally {
        if (active) setIsCalculating(false);
      }
    }

    runAnalysis();
    return () => {
      active = false;
    };
  }, [
    isInitializing,
    localTeam,
    opponentTeam,
    region,
    selectedMap,
    draftSide,
    phase,
    timeRange,
    localBans,
    globalBans,
    enemyBans,
    localPicks,
    enemyPicks,
    fearlessMode,
    fearlessLocalBurned,
    fearlessEnemyBurned,
    upcomingMaps,
  ]);

  const brawlerById = useMemo(() => {
    const map = new Map<number, SimpleBrawler>();
    allBrawlers.forEach((b) => map.set(b.id, b));
    return map;
  }, [allBrawlers]);

  const allUsedBrawlerIds = useMemo(() => {
    const set = new Set<number>();
    [
      ...globalBans,
      ...localBans,
      ...enemyBans,
      ...localPicks,
      ...enemyPicks,
    ].forEach((id) => {
      if (id && id > 0) set.add(id);
    });
    if (fearlessMode === "hard") {
      [...fearlessLocalBurned, ...fearlessEnemyBurned].forEach((id) => set.add(id));
    } else if (fearlessMode === "soft") {
      if (modalConfig.targetType === "localPick" || modalConfig.targetType === "enemyBan") {
        fearlessLocalBurned.forEach((id) => set.add(id));
      } else if (modalConfig.targetType === "enemyPick" || modalConfig.targetType === "localBan") {
        fearlessEnemyBurned.forEach((id) => set.add(id));
      }
    }
    return set;
  }, [
    globalBans,
    localBans,
    enemyBans,
    localPicks,
    enemyPicks,
    fearlessMode,
    fearlessLocalBurned,
    fearlessEnemyBurned,
    modalConfig.targetType,
  ]);

  const pickOrders = useMemo(() => getPickOrderNumbers(draftSide), [draftSide]);

  const openModalForSlot = (
    targetType: "localBan" | "globalBan" | "enemyBan" | "localPick" | "enemyPick",
    index: number,
    title: string,
    currentSelectedId: number | null
  ) => {
    setModalConfig({
      isOpen: true,
      targetType,
      index,
      title,
      currentSelectedId,
    });
  };

  const assignToSlot = (
    targetType: "localBan" | "globalBan" | "enemyBan" | "localPick" | "enemyPick",
    index: number,
    brawlerId: number | null
  ) => {
    if (targetType === "localBan") {
      setLocalBans((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    } else if (targetType === "globalBan") {
      setGlobalBans((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    } else if (targetType === "enemyBan") {
      setEnemyBans((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    } else if (targetType === "localPick") {
      setLocalPicks((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    } else if (targetType === "enemyPick") {
      setEnemyPicks((prev) => {
        const next = [...prev];
        next[index] = brawlerId;
        return next;
      });
    }
  };

  // 1-Click Quick Assign from Recommendation Card
  const handleQuickAssign = (brawlerId: number) => {
    if (phase === "bans") {
      if (viewMode === "local") {
        const idx = localBans.findIndex((x) => !x);
        if (idx !== -1) assignToSlot("localBan", idx, brawlerId);
      } else {
        const idx = enemyBans.findIndex((x) => !x);
        if (idx !== -1) assignToSlot("enemyBan", idx, brawlerId);
      }
    } else {
      if (viewMode === "local") {
        const idx = localPicks.findIndex((x) => !x);
        if (idx !== -1) assignToSlot("localPick", idx, brawlerId);
      } else {
        const idx = enemyPicks.findIndex((x) => !x);
        if (idx !== -1) assignToSlot("enemyPick", idx, brawlerId);
      }
    }
  };

  const canQuickAssign = useMemo(() => {
    if (phase === "bans") {
      return viewMode === "local"
        ? localBans.some((x) => !x)
        : enemyBans.some((x) => !x);
    }
    return viewMode === "local"
      ? localPicks.some((x) => !x)
      : enemyPicks.some((x) => !x);
  }, [phase, viewMode, localBans, enemyBans, localPicks, enemyPicks]);

  const loadSetIntoBoard = (setDraft: FearlessSetDraft, index: number) => {
    isSwitchingSetRef.current = true;
    setActiveSetIndex(index);
    setSelectedMap(setDraft.map);
    setDraftSide(setDraft.draftSide);
    setPhase(setDraft.phase);
    setLocalBans([...setDraft.localBans]);
    setEnemyBans([...setDraft.enemyBans]);
    setLocalPicks([...setDraft.localPicks]);
    setEnemyPicks([...setDraft.enemyPicks]);
    setTimeout(() => {
      isSwitchingSetRef.current = false;
    }, 0);
  };

  const handleFearlessModeChange = (nextMode: FearlessMode) => {
    setFearlessMode(nextMode);
    if (nextMode !== "off" && seriesSets.length === 0) {
      const firstSet: FearlessSetDraft = {
        id: `set-1-${Date.now()}`,
        map: selectedMap,
        draftSide,
        phase,
        localBans: [...localBans],
        enemyBans: [...enemyBans],
        localPicks: [...localPicks],
        enemyPicks: [...enemyPicks],
        saved: false,
      };
      setSeriesSets([firstSet]);
      setActiveSetIndex(0);
    }
  };

  const handleAddPlannedMap = () => {
    if (seriesSets.length >= 5) return;
    const newSet = createEmptySetDraft(null, draftSide);
    const nextList = [...seriesSets, newSet];
    setSeriesSets(nextList);
    loadSetIntoBoard(newSet, nextList.length - 1);
  };

  const handleDeleteSeriesSet = (idxToDelete: number) => {
    if (seriesSets.length <= 1) {
      const resetSet = createEmptySetDraft(selectedMap, draftSide);
      setSeriesSets([resetSet]);
      loadSetIntoBoard(resetSet, 0);
      return;
    }
    const nextList = seriesSets.filter((_, idx) => idx !== idxToDelete);
    const nextActiveIdx =
      idxToDelete === activeSetIndex
        ? Math.max(0, idxToDelete - 1)
        : idxToDelete < activeSetIndex
        ? activeSetIndex - 1
        : activeSetIndex;
    setSeriesSets(nextList);
    loadSetIntoBoard(nextList[nextActiveIdx], nextActiveIdx);
  };

  const handleResetMapDraft = () => {
    setLocalBans([null, null, null]);
    setEnemyBans([null, null, null]);
    setLocalPicks([null, null, null]);
    setEnemyPicks([null, null, null]);
  };

  const handleClearEverything = () => {
    setGlobalBans([null, null, null, null]);
    handleResetMapDraft();
    if (fearlessMode !== "off") {
      const fresh = createEmptySetDraft(selectedMap, draftSide);
      setSeriesSets([fresh]);
      setActiveSetIndex(0);
    }
  };

  const activeList: DraftRecommendation[] = useMemo(() => {
    if (!analysis) return [];
    if (phase === "bans") {
      return viewMode === "local"
        ? analysis.localBanRecs
        : analysis.enemyBanRecs;
    }
    return viewMode === "local"
      ? analysis.localPickRecs
      : analysis.enemyPickRecs;
  }, [analysis, phase, viewMode]);

  const localName = localTeam?.name || "LOCAL";
  const enemyName = opponentTeam?.name || "OPPONENT";

  if (isInitializing) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px] text-gray-400 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
        <p className="text-xs font-bold uppercase tracking-wider">
          Loading Draft Assistant...
        </p>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-500">
      {/* ============================================================ */}
      {/* 1. HEADER                                                    */}
      {/* ============================================================ */}
      <div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
          <span className="text-primary">{t("draft.title")}</span> {t("draft.titleSuffix")}
        </h1>
      </div>

      {/* ============================================================ */}
      {/* 2. MAIN LAYOUT: CONSOLE (LEFT) | BOARD + RECS (RIGHT)        */}
      {/* ============================================================ */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-[410px_1fr] xl:grid-cols-[440px_1fr] gap-5 ${
          fearlessMode !== "off" ? "items-stretch" : "items-start"
        }`}
      >
        {/* ============ LEFT COLUMN: FILTERS CONSOLE + FEARLESS MAPS ============ */}
        <div className="flex flex-col gap-3">
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl space-y-3">
            <div className="border-b border-white/10 pb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-white/70" />
                <span className="text-xs font-black uppercase tracking-wider text-white">
                  {t("common.filters")}
                </span>
              </div>
              {fearlessMode !== "off" && (
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-primary/15 text-primary border border-primary/30">
                  M{activeSetIndex + 1}
                </span>
              )}
            </div>

            {/* 0. FEARLESS DRAFT (OFF / SOFT / HARD) */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-primary" />
                {t("draft.fearless")}
              </span>
              <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 gap-1">
                {(
                  [
                    { id: "off", label: "OFF" },
                    { id: "soft", label: "SOFT" },
                    { id: "hard", label: "HARD" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleFearlessModeChange(opt.id)}
                    className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all focus:outline-none ${
                      fearlessMode === opt.id
                        ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

          {/* 1. DRAFT SIDE (FP/LP) & DRAFT PHASE (BANS/PICKS) */}
          <div className="grid grid-cols-2 gap-3">
            {/* Side: First Pick (Dark Blue) vs Last Pick (Red) */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                {L("Your Side", "先攻 / 後攻")}
              </span>
              <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 gap-1">
                <button
                  type="button"
                  onClick={() => setDraftSide("FP")}
                  className={`flex-1 py-1.5 text-[10px] font-black rounded-lg transition-all focus:outline-none ${
                    draftSide === "FP"
                      ? "bg-blue-950/90 text-blue-300 shadow-lg shadow-blue-950/50 border border-blue-500/50"
                      : "text-gray-400 hover:text-blue-300"
                  }`}
                >
                  {L("FP (1st)", "先攻 (FP)")}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftSide("LP")}
                  className={`flex-1 py-1.5 text-[10px] font-black rounded-lg transition-all focus:outline-none ${
                    draftSide === "LP"
                      ? "bg-red-950/90 text-red-300 shadow-lg shadow-red-950/50 border border-red-500/50"
                      : "text-gray-400 hover:text-red-300"
                  }`}
                >
                  {L("LP (6th)", "後攻 (LP)")}
                </button>
              </div>
            </div>

            {/* Phase: Bans vs Picks */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                {L("Draft Phase", "ドラフトフェーズ")}
              </span>
              <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 gap-1">
                {(
                  [
                    { id: "bans", label: L("Bans", "BAN") },
                    { id: "picks", label: L("Picks", "ピック") },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPhase(opt.id);
                      setViewMode("local");
                    }}
                    className={`flex-1 py-1.5 text-[10px] font-black uppercase rounded-lg transition-all focus:outline-none ${
                      phase === opt.id
                        ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. TIME RANGE (COMPACTO EN UNA SOLA FILA CON CUSTOM AL LADO) */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {L("Time Range", "集計期間")}
            </span>
            <div className="flex items-center gap-1.5">
              <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 items-center gap-1 shrink-0">
                {[
                  { label: "7D", value: "7" },
                  { label: "14D", value: "14" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setTimeRange({
                        ...timeRange,
                        mode: "days",
                        days: opt.value,
                      })
                    }
                    className={`px-2.5 py-1.5 text-[10px] font-black rounded-lg transition-all focus:outline-none ${
                      timeRange.mode === "days" && timeRange.days === opt.value
                        ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setTimeRange({
                      ...timeRange,
                      mode: timeRange.mode === "custom" ? "days" : "custom",
                    })
                  }
                  className={`px-2 py-1.5 rounded-lg transition-all flex items-center justify-center focus:outline-none ${
                    timeRange.mode === "custom"
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]"
                      : "text-gray-400 hover:text-white"
                  }`}
                  title="Custom Date Range"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
              </div>

              {timeRange.mode === "custom" && (
                <div className="flex-1 min-w-0 flex items-center justify-between rounded-xl px-2 py-1.5 border border-white/10 shadow-inner bg-black/40 gap-1">
                  <input
                    type="date"
                    value={timeRange.startDate}
                    onChange={(e) =>
                      setTimeRange({ ...timeRange, startDate: e.target.value })
                    }
                    className="text-[10px] text-white font-bold focus:outline-none [color-scheme:dark] w-[94px] bg-transparent"
                  />
                  <span className="text-[9px] font-black text-gray-500 shrink-0">
                    -
                  </span>
                  <input
                    type="date"
                    value={timeRange.endDate}
                    onChange={(e) =>
                      setTimeRange({ ...timeRange, endDate: e.target.value })
                    }
                    className="text-[10px] text-white font-bold focus:outline-none [color-scheme:dark] w-[94px] bg-transparent"
                  />
                </div>
              )}
            </div>
          </div>

          {/* 3. REGION DATA */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
              {L("Region Data", "リージョンデータ")}
            </span>
            <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 flex-wrap gap-1">
              {REGIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRegion(r)}
                  className={`flex-1 min-w-[50px] py-1.5 text-[10px] font-black rounded-lg transition-all ${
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

          {/* 4. TEAM LOCAL | TEAM OPPONENT (EN LA MISMA FILA) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1 truncate">
                  <Users className="w-3 h-3 text-primary shrink-0" />
                  <span className="truncate">{L("Team Local", "自チーム")}</span>
                </span>
                {localTeam && (
                  <button
                    type="button"
                    onClick={() => setLocalTeam(null)}
                    className="text-[10px] text-primary hover:underline font-bold shrink-0"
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

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1 truncate">
                  <Users className="w-3 h-3 text-red-400 shrink-0" />
                  <span className="truncate">{L("Team Opponent", "相手チーム")}</span>
                </span>
                {opponentTeam && (
                  <button
                    type="button"
                    onClick={() => setOpponentTeam(null)}
                    className="text-[10px] text-red-400 hover:underline font-bold shrink-0"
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

          {/* 5. MATCH MAP (CON BUSCADOR + PREVIEW SOLO COMP MAPS) */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-green-400" />
              {L("Match Map", "試合マップ")}
            </span>
            <CompactMapPicker
              maps={availableCompMaps}
              selectedMap={selectedMap}
              onSelectMap={setSelectedMap}
            />
          </div>

          {/* 6. RESET BUTTONS */}
          <div className="pt-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleResetMapDraft}
              className="h-9 px-3 rounded-xl bg-black/50 hover:bg-white/10 border border-white/10 text-[11px] font-black uppercase tracking-wider text-gray-300 hover:text-white transition-all flex items-center justify-center gap-1.5"
              title={L("Reset map bans & picks while keeping Global Bans", "グローバルBANを残したままこのマップのドラフトをリセット")}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {L("Reset Map", "マップリセット")}
            </button>
            <button
              type="button"
              onClick={handleClearEverything}
              className="h-9 px-3 rounded-xl bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] text-[11px] font-black uppercase tracking-wider transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-1.5"
              title={L("Reset everything including Global Bans and Fearless series", "グローバルBANやフィアレス履歴を含めすべてリセット")}
            >
              {L("Clear All", "すべてクリア")}
            </button>
          </div>
          </div>

          {/* ============ FEARLESS SERIES MAPS CARD (BELOW FILTERS) ============ */}
          {fearlessMode !== "off" && (
            <div className="flex-1 flex flex-col border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-3 shadow-xl gap-2">
              <div className="border-b border-white/10 pb-2 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-primary" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-white">
                    {t("common.maps")}
                  </span>
                  <span className="text-[10px] font-black text-gray-500 tabular-nums">
                    {seriesSets.length}/5
                  </span>
                </div>
                {seriesSets.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddPlannedMap}
                    className="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[9.5px] font-black uppercase tracking-wider text-gray-300 hover:text-white transition-all flex items-center gap-1"
                    title={L("Add another map slot (up to 5)", "マップスロットを追加（最大5）")}
                  >
                    <Plus className="w-3 h-3 text-primary" />
                    {L("Add Map", "マップ追加")}
                  </button>
                )}
              </div>

              <div className="flex-1 flex flex-col gap-1.5 justify-between">
                {seriesSets.map((setItem, idx) => {
                  const isActive = idx === activeSetIndex;
                  const isComplete =
                    setItem.localPicks.every((p) => p !== null) &&
                    setItem.enemyPicks.every((p) => p !== null);
                  const modeIcon = getModeIconUrl(setItem.map?.mode);
                  return (
                    <div
                      key={setItem.id}
                      onClick={() => {
                        if (idx !== activeSetIndex) {
                          loadSetIntoBoard(setItem, idx);
                        }
                      }}
                      className={`group relative rounded-xl border px-2.5 py-1.5 cursor-pointer transition-all space-y-1.5 ${
                        isActive
                          ? "bg-primary/10 border-primary/50 shadow-md shadow-primary/10"
                          : "bg-black/35 border-white/10 hover:border-white/25 hover:bg-black/50"
                      }`}
                    >
                      {/* Top row: Set #, Mode Icon, Map Name, Delete */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                              isActive
                                ? "bg-primary text-[var(--color-on-primary)]"
                                : isComplete
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                : "bg-white/10 text-gray-400"
                            }`}
                          >
                            M{idx + 1}
                          </span>
                          {modeIcon ? (
                            <img
                              src={modeIcon}
                              alt={setItem.map?.mode || ""}
                              className="w-3.5 h-3.5 object-contain shrink-0"
                            />
                          ) : (
                            <MapPin className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                          )}
                          <span className="text-[11px] font-black uppercase tracking-tight text-white truncate">
                            {setItem.map ? setItem.map.name : "Select Map"}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isComplete && (
                            <Check className="w-3 h-3 text-emerald-400" />
                          )}
                          {seriesSets.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSeriesSet(idx);
                              }}
                              className="p-0.5 rounded text-gray-500 hover:text-red-400 hover:bg-white/5 opacity-0 group-hover:opacity-100 transition-all"
                              title="Remove set"
                            >
                              <XIcon className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom row: The 6 played brawlers (3 Local vs 3 Opponent) */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1">
                          {setItem.localPicks.map((bId, pIdx) => {
                            const b = bId ? brawlerById.get(bId) : null;
                            return (
                              <div
                                key={`s-${idx}-lp-${pIdx}`}
                                className={`w-7 h-7 rounded-md overflow-hidden border flex items-center justify-center ${
                                  b
                                    ? "bg-primary/15 border-primary/40"
                                    : "bg-black/40 border-white/10"
                                }`}
                                title={b ? `${localName}: ${b.name}` : "Empty slot"}
                              >
                                {b ? (
                                  <BrawlerImage
                                    id={b.id}
                                    name={b.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[8px] font-black text-gray-700">
                                    -
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <span className="text-[8.5px] font-black text-gray-500 uppercase px-1">
                          VS
                        </span>

                        <div className="flex items-center gap-1">
                          {setItem.enemyPicks.map((bId, pIdx) => {
                            const b = bId ? brawlerById.get(bId) : null;
                            return (
                              <div
                                key={`s-${idx}-ep-${pIdx}`}
                                className={`w-7 h-7 rounded-md overflow-hidden border flex items-center justify-center ${
                                  b
                                    ? "bg-red-950/40 border-red-500/40"
                                    : "bg-black/40 border-white/10"
                                }`}
                                title={b ? `${enemyName}: ${b.name}` : "Empty slot"}
                              >
                                {b ? (
                                  <BrawlerImage
                                    id={b.id}
                                    name={b.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span className="text-[8px] font-black text-gray-700">
                                    -
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ============ RIGHT COLUMN: DRAFT BOARD (TOP) + RECS (BOTTOM) ============ */}
        <div className="space-y-3 w-full min-w-0">
          {/* ---------- TOP: COMPACT LIVE DRAFT BOARD ---------- */}
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl space-y-3">
            {/* Turn Banner */}
            <div className="flex items-center gap-2 border-b border-white/10 pb-2.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  analysis?.turnInfo.activeActor === "local"
                    ? "bg-primary animate-pulse"
                    : analysis?.turnInfo.activeActor === "enemy"
                    ? "bg-red-500 animate-pulse"
                    : "bg-emerald-400"
                }`}
              />
              <span className="text-xs font-black uppercase tracking-wider text-white">
                {analysis?.turnInfo.label || "Draft Board"}
              </span>
            </div>

            {/* GLOBAL BANS CENTERED TOP ROW */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-1.5">
                <CustomBanIcon className="w-3.5 h-3.5 text-white/60" />
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-300">
                  {L("Global Bans", "グローバルBAN")}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 w-full max-w-[340px]">
                {globalBans.map((bId, idx) => {
                  const brawler = bId ? brawlerById.get(bId) : null;
                  return (
                    <div key={`gban-${idx}`} className="relative group">
                      <button
                        type="button"
                        onClick={() =>
                          openModalForSlot(
                            "globalBan",
                            idx,
                            `Global Ban #${idx + 1}`,
                            bId
                          )
                        }
                        className={`w-full h-11 rounded-lg border flex items-center justify-center overflow-hidden transition-all ${
                          brawler
                            ? "bg-black/70 border-white/20"
                            : "bg-black/40 border-white/10 hover:border-white/25"
                        }`}
                        title={
                          brawler
                            ? `Global Ban: ${brawler.name}`
                            : `Global Ban #${idx + 1}`
                        }
                      >
                        {brawler ? (
                          <BrawlerImage
                            id={brawler.id}
                            name={brawler.name}
                            className="w-8 h-8 grayscale opacity-80"
                          />
                        ) : (
                          <span className="text-[9px] font-black text-gray-600">
                            G{idx + 1}
                          </span>
                        )}
                      </button>
                      {brawler && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            assignToSlot("globalBan", idx, null);
                          }}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/20 text-gray-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <XIcon className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FEARLESS BURNED STRIP (only when previous sets have burned brawlers) */}
            {fearlessMode !== "off" &&
              (fearlessLocalBurned.length > 0 ||
                fearlessEnemyBurned.length > 0) && (
                <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-primary" />
                    <span className="text-[9.5px] font-black uppercase tracking-widest text-gray-400">
                      {L(`Fearless Burned (${fearlessMode.toUpperCase()})`, `フィアレス使用済み (${fearlessMode.toUpperCase()})`)}
                    </span>
                  </div>

                  {fearlessMode === "hard" ? (
                    <div className="flex items-center flex-wrap gap-1">
                      {Array.from(
                        new Set([
                          ...fearlessLocalBurned,
                          ...fearlessEnemyBurned,
                        ])
                      ).map((bId) => {
                        const b = brawlerById.get(bId);
                        if (!b) return null;
                        return (
                          <div
                            key={`burn-h-${bId}`}
                            className="w-7 h-7 rounded-md overflow-hidden border border-white/15 bg-black/70 relative"
                            title={`Burned: ${b.name}`}
                          >
                            <BrawlerImage
                              id={b.id}
                              name={b.name}
                              className="w-full h-full object-cover grayscale opacity-60"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex items-center flex-wrap gap-3">
                      {fearlessLocalBurned.length > 0 && (
                        <div className="flex items-center gap-1">
                          <span className="text-[9px] font-black text-primary uppercase mr-0.5">
                            {localName}:
                          </span>
                          {fearlessLocalBurned.map((bId) => {
                            const b = brawlerById.get(bId);
                            if (!b) return null;
                            return (
                              <div
                                key={`burn-l-${bId}`}
                                className="w-7 h-7 rounded-md overflow-hidden border border-primary/40 bg-black/70"
                                title={`${localName} Burned: ${b.name}`}
                              >
                                <BrawlerImage
                                  id={b.id}
                                  name={b.name}
                                  className="w-full h-full object-cover grayscale opacity-65"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {fearlessEnemyBurned.length > 0 && (
                        <div className="flex items-center gap-1">
                          <span className="text-[9px] font-black text-red-400 uppercase mr-0.5">
                            {enemyName}:
                          </span>
                          {fearlessEnemyBurned.map((bId) => {
                            const b = brawlerById.get(bId);
                            if (!b) return null;
                            return (
                              <div
                                key={`burn-e-${bId}`}
                                className="w-7 h-7 rounded-md overflow-hidden border border-red-500/40 bg-black/70"
                                title={`${enemyName} Burned: ${b.name}`}
                              >
                                <BrawlerImage
                                  id={b.id}
                                  name={b.name}
                                  className="w-full h-full object-cover grayscale opacity-65"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            {/* 4 VERTICAL COLUMNS: BANS TEAM 1 | PICKS TEAM 1 | PICKS TEAM 2 | BANS TEAM 2 */}
            <div className="grid grid-cols-2 md:grid-cols-[0.68fr_1.32fr_1.32fr_0.68fr] gap-2.5 items-stretch">
              {/* COL 1: BANS TEAM 1 (Smaller) */}
              <div className="rounded-xl bg-black/35 border border-white/10 p-2 flex flex-col gap-1.5">
                <div className="flex items-center justify-center gap-1 pb-1 border-b border-white/10">
                  <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 truncate">
                    Bans {localName}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 flex-1 justify-between">
                  {localBans.map((bId, idx) => {
                    const brawler = bId ? brawlerById.get(bId) : null;
                    const isActiveSlot =
                      analysis?.turnInfo.activeSlotType === "localBan" &&
                      analysis?.turnInfo.activeSlotIndex === idx;
                    return (
                      <div key={`lban-${idx}`} className="relative group flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            openModalForSlot(
                              "localBan",
                              idx,
                              `${localName} Ban #${idx + 1}`,
                              bId
                            )
                          }
                          className={`w-full h-11 rounded-lg border flex items-center justify-center gap-1.5 px-1.5 transition-all ${
                            brawler
                              ? "bg-black/65 border-white/20"
                              : isActiveSlot
                              ? "bg-primary/10 border-primary/60 animate-pulse"
                              : "bg-black/30 border-white/10 hover:border-white/25"
                          }`}
                        >
                          {brawler ? (
                            <>
                              <BrawlerImage
                                id={brawler.id}
                                name={brawler.name}
                                className="w-7 h-7 grayscale opacity-75 shrink-0"
                              />
                              <span className="text-[9px] font-bold text-gray-300 truncate hidden xl:inline">
                                {brawler.name}
                              </span>
                            </>
                          ) : (
                            <span className="text-[10px] font-black text-gray-600">
                              {idx + 1}
                            </span>
                          )}
                        </button>
                        {brawler && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              assignToSlot("localBan", idx, null);
                            }}
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/20 text-gray-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <XIcon className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* COL 2: PICKS TEAM 1 (Larger) */}
              <div className="rounded-xl bg-black/40 border border-primary/30 p-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between pb-1 border-b border-primary/20">
                  <span className="text-[10px] font-black uppercase tracking-wider text-primary flex items-center gap-1.5 truncate">
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    Picks {localName}
                  </span>
                  <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/30 shrink-0">
                    {draftSide === "FP" ? "FP" : "LP"}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 flex-1 justify-between">
                  {localPicks.map((bId, idx) => {
                    const brawler = bId ? brawlerById.get(bId) : null;
                    const orderNum = pickOrders.localOrder[idx];
                    const isActiveSlot =
                      analysis?.turnInfo.activeSlotType === "localPick" &&
                      analysis?.turnInfo.activeSlotIndex === idx;
                    return (
                      <div key={`lpick-${idx}`} className="relative group flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            openModalForSlot(
                              "localPick",
                              idx,
                              `${localName} Pick #${orderNum}`,
                              bId
                            )
                          }
                          className={`w-full h-12 rounded-lg border flex items-center justify-between px-2.5 gap-2 transition-all ${
                            brawler
                              ? "bg-primary/10 border-primary/45"
                              : isActiveSlot
                              ? "bg-primary/15 border-primary shadow-[0_0_12px_rgba(var(--primary-color),0.25)]"
                              : "bg-black/35 border-white/10 hover:border-primary/40"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`text-[10px] font-black w-5 text-center shrink-0 ${
                                isActiveSlot || brawler
                                  ? "text-primary"
                                  : "text-gray-500"
                              }`}
                            >
                              #{orderNum}
                            </span>
                            {brawler ? (
                              <>
                                <BrawlerImage
                                  id={brawler.id}
                                  name={brawler.name}
                                  className="w-9 h-9 shrink-0"
                                />
                                <span className="text-xs font-black uppercase text-white truncate">
                                  {brawler.name}
                                </span>
                              </>
                            ) : (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                Pick {idx + 1}
                              </span>
                            )}
                          </div>
                          {!brawler && (orderNum === 1 || orderNum === 6) && (
                            <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 text-gray-400">
                              {orderNum === 1 ? "FP" : "LP"}
                            </span>
                          )}
                        </button>
                        {brawler && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              assignToSlot("localPick", idx, null);
                            }}
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/20 text-gray-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <XIcon className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* COL 3: PICKS TEAM 2 (Larger) */}
              <div className="rounded-xl bg-black/40 border border-red-500/30 p-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between pb-1 border-b border-red-500/20">
                  <span className="text-[10px] font-black uppercase tracking-wider text-red-400 flex items-center gap-1.5 truncate">
                    <Swords className="w-3.5 h-3.5 shrink-0" />
                    Picks {enemyName}
                  </span>
                  <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 shrink-0">
                    {draftSide === "FP" ? "LP" : "FP"}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 flex-1 justify-between">
                  {enemyPicks.map((bId, idx) => {
                    const brawler = bId ? brawlerById.get(bId) : null;
                    const orderNum = pickOrders.enemyOrder[idx];
                    const isActiveSlot =
                      analysis?.turnInfo.activeSlotType === "enemyPick" &&
                      analysis?.turnInfo.activeSlotIndex === idx;
                    return (
                      <div key={`epick-${idx}`} className="relative group flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            openModalForSlot(
                              "enemyPick",
                              idx,
                              `${enemyName} Pick #${orderNum}`,
                              bId
                            )
                          }
                          className={`w-full h-12 rounded-lg border flex items-center justify-between px-2.5 gap-2 transition-all ${
                            brawler
                              ? "bg-red-950/30 border-red-500/45"
                              : isActiveSlot
                              ? "bg-red-500/15 border-red-500 shadow-[0_0_12px_rgba(239,68,68,0.2)]"
                              : "bg-black/35 border-white/10 hover:border-red-500/40"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`text-[10px] font-black w-5 text-center shrink-0 ${
                                isActiveSlot || brawler
                                  ? "text-red-400"
                                  : "text-gray-500"
                              }`}
                            >
                              #{orderNum}
                            </span>
                            {brawler ? (
                              <>
                                <BrawlerImage
                                  id={brawler.id}
                                  name={brawler.name}
                                  className="w-9 h-9 shrink-0"
                                />
                                <span className="text-xs font-black uppercase text-white truncate">
                                  {brawler.name}
                                </span>
                              </>
                            ) : (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                                Pick {idx + 1}
                              </span>
                            )}
                          </div>
                          {!brawler && (orderNum === 1 || orderNum === 6) && (
                            <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-white/5 text-gray-400">
                              {orderNum === 1 ? "FP" : "LP"}
                            </span>
                          )}
                        </button>
                        {brawler && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              assignToSlot("enemyPick", idx, null);
                            }}
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/20 text-gray-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <XIcon className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* COL 4: BANS TEAM 2 (Smaller) */}
              <div className="rounded-xl bg-black/35 border border-white/10 p-2 flex flex-col gap-1.5">
                <div className="flex items-center justify-center gap-1 pb-1 border-b border-white/10">
                  <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 truncate">
                    Bans {enemyName}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 flex-1 justify-between">
                  {enemyBans.map((bId, idx) => {
                    const brawler = bId ? brawlerById.get(bId) : null;
                    const isActiveSlot =
                      analysis?.turnInfo.activeSlotType === "enemyBan" &&
                      analysis?.turnInfo.activeSlotIndex === idx;
                    return (
                      <div key={`eban-${idx}`} className="relative group flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            openModalForSlot(
                              "enemyBan",
                              idx,
                              `${enemyName} Ban #${idx + 1}`,
                              bId
                            )
                          }
                          className={`w-full h-11 rounded-lg border flex items-center justify-center gap-1.5 px-1.5 transition-all ${
                            brawler
                              ? "bg-black/65 border-white/20"
                              : isActiveSlot
                              ? "bg-red-500/10 border-red-500/60 animate-pulse"
                              : "bg-black/30 border-white/10 hover:border-white/25"
                          }`}
                        >
                          {brawler ? (
                            <>
                              <BrawlerImage
                                id={brawler.id}
                                name={brawler.name}
                                className="w-7 h-7 grayscale opacity-75 shrink-0"
                              />
                              <span className="text-[9px] font-bold text-gray-300 truncate hidden xl:inline">
                                {brawler.name}
                              </span>
                            </>
                          ) : (
                            <span className="text-[10px] font-black text-gray-600">
                              {idx + 1}
                            </span>
                          )}
                        </button>
                        {brawler && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              assignToSlot("enemyBan", idx, null);
                            }}
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black border border-white/20 text-gray-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <XIcon className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* LIVE WIN PROBABILITY BAR */}
            {analysis && (
              <div className="pt-1 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                  <span className="text-primary">
                    {localName} {analysis.winProbability.localWinPct}%
                  </span>
                  <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">
                    {L("MATCHUP %", "予想勝率")}
                  </span>
                  <span className="text-red-400">
                    {analysis.winProbability.enemyWinPct}% {enemyName}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-red-500/35 overflow-hidden border border-white/10 flex">
                  <div
                    className="h-full bg-primary transition-all duration-500"
                    style={{
                      width: `${analysis.winProbability.localWinPct}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* ---------- BOTTOM: RECOMMENDATIONS PANEL (MISMO FORMATO QUE GLOBAL BANS) ---------- */}
          <div className="space-y-2.5">
            {/* Header + Tabs (Clearly separates YOUR recs vs ENEMY predictions!) */}
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl px-4 py-2.5 shadow-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {phase === "bans" ? (
                  <CustomBanIcon className="w-4 h-4 text-white/70 shrink-0" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-primary shrink-0" />
                )}
                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                  {phase === "bans"
                    ? viewMode === "local"
                      ? L(`Best Map Bans for ${localName}`, `${localName} のおすすめBAN`)
                      : L(`Predicted Bans by ${enemyName}`, `${enemyName} のBAN予測`)
                    : viewMode === "local"
                    ? L(`Best Picks for ${localName}`, `${localName} のおすすめピック`)
                    : L(`Predicted Next Pick by ${enemyName}`, `${enemyName} の次ピック予測`)}
                </h2>
                {isCalculating && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary ml-1" />
                )}
              </div>

              {/* Clean View Toggle: Assistant (Local) / Predictor (Opponent) */}
              <div className="flex rounded-xl p-1 border border-white/10 bg-black/40 gap-1">
                <button
                  type="button"
                  onClick={() => setViewMode("local")}
                  className={`px-3 py-1 text-[10px] font-black uppercase rounded-lg transition-all focus:outline-none ${
                    viewMode === "local"
                      ? "bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] border border-[var(--filter-active-border)] shadow"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {L(`Assistant (${localName})`, `推奨 (${localName})`)}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("enemy")}
                  className={`px-3 py-1 text-[10px] font-black uppercase rounded-lg transition-all focus:outline-none ${
                    viewMode === "enemy"
                      ? "bg-red-500/20 text-red-300 border border-red-500/40 shadow"
                      : "text-gray-400 hover:text-white"
                  }`}
                >
                  {L(`Predictor (${enemyName})`, `相手予測 (${enemyName})`)}
                </button>
              </div>
            </div>

            {/* 2-COLUMN COMPACT GRID: LEFT (1-9) | RIGHT (10-18) */}
            {activeList.length > 0 ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 items-start">
                {[activeList.slice(0, 9), activeList.slice(9, 18)].map(
                  (colItems, colIdx) => (
                    <div key={`rec-col-${colIdx}`} className="space-y-1.5">
                      {colItems.map((rec, rowIdx) => {
                        const globalIdx = colIdx * 9 + rowIdx;
                        const isTop1 = globalIdx === 0;
                        const isTop2 = globalIdx === 1;
                        const isEnemyView = viewMode === "enemy";

                        return (
                          <div
                            key={rec.brawlerId}
                            className={`relative overflow-hidden rounded-xl border px-3 py-2 shadow-md backdrop-blur-xl transition-all flex items-center justify-between gap-2.5 ${
                              isTop1 || isTop2
                                ? isEnemyView
                                  ? "bg-[#0c1017]/90 border-red-500/40 shadow-red-500/10"
                                  : "bg-[#0c1017]/90 border-primary/40 shadow-primary/10"
                                : "bg-[#0c1017]/70 border-white/10 hover:border-white/20"
                            }`}
                          >
                            {/* LEFT: Avatar + Rank/Name + Ultra-compact inline metrics */}
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div
                                className={`w-10 h-10 rounded-lg overflow-hidden shrink-0 flex items-center justify-center p-0.5 border shadow-inner ${
                                  isTop1 || isTop2
                                    ? isEnemyView
                                      ? "bg-red-950/40 border-red-500/50"
                                      : "bg-primary/15 border-primary/45"
                                    : "bg-black/50 border-white/10"
                                }`}
                              >
                                <BrawlerImage
                                  id={rec.brawlerId}
                                  name={rec.brawlerName}
                                  className="w-full h-full object-contain drop-shadow"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                {/* Top line: Rank + Name + optional KEY future set badge */}
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`text-[10px] font-black shrink-0 ${
                                      isTop1 || isTop2
                                        ? isEnemyView
                                          ? "text-red-400"
                                          : "text-primary"
                                        : "text-gray-500"
                                    }`}
                                  >
                                    #{globalIdx + 1}
                                  </span>
                                  <h3 className="text-sm font-black text-white uppercase tracking-tight truncate leading-tight">
                                    {rec.brawlerName}
                                  </h3>
                                  {rec.keyFutureSets &&
                                    rec.keyFutureSets.length > 0 && (
                                      <span
                                        className="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 shrink-0"
                                        title={`High priority on upcoming ${rec.keyFutureSets
                                          .map((n) => `Map ${n}`)
                                          .join(", ")}`}
                                      >
                                        KEY {rec.keyFutureSets.map((n) => `M${n}`).join("/")}
                                      </span>
                                    )}
                                </div>

                                {/* Bottom line: Mini inline metrics */}
                                <div className="flex items-center flex-wrap gap-x-2.5 gap-y-0.5 mt-1 text-[9.5px] font-bold leading-none">
                                  {phase === "picks" ? (
                                    <>
                                      <span className="text-gray-500">
                                        {rec.vsEnemyWR !== null
                                          ? "VS "
                                          : "WR MAP "}
                                        <span
                                          className={`font-black ${
                                            rec.vsEnemyWR !== null
                                              ? rec.vsEnemyWR >= 52
                                                ? "text-emerald-400"
                                                : rec.vsEnemyWR <= 47
                                                ? "text-red-400"
                                                : "text-white"
                                              : "text-emerald-400"
                                          }`}
                                        >
                                          {rec.vsEnemyWR !== null
                                            ? `${rec.vsEnemyWR.toFixed(1)}%`
                                            : `${rec.mapWinRate.toFixed(1)}%`}
                                        </span>
                                      </span>

                                      {rec.synergyWR !== null && (
                                        <span className="text-gray-500">
                                          SYN{" "}
                                          <span className="font-black text-emerald-400">
                                            {rec.synergyWR.toFixed(1)}%
                                          </span>
                                        </span>
                                      )}

                                      <span className="text-gray-500">
                                        {isEnemyView
                                          ? `${enemyName} PR `
                                          : `${localName} PR `}
                                        <span
                                          className={`font-black ${
                                            isEnemyView
                                              ? "text-red-400"
                                              : "text-yellow-400"
                                          }`}
                                        >
                                          {rec.teamPickRate.toFixed(1)}%
                                        </span>
                                      </span>

                                      <span className="text-gray-500">
                                        PR MAP{" "}
                                        <span className="font-black text-primary">
                                          {rec.pickRate.toFixed(1)}%
                                        </span>
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="text-gray-500">
                                        {isEnemyView
                                          ? `${localName} PR `
                                          : `${enemyName} PR `}
                                        <span className="font-black text-red-400">
                                          {rec.teamPickRate.toFixed(1)}%
                                        </span>
                                      </span>

                                      <span className="text-gray-500">
                                        BAN{" "}
                                        <span className="font-black text-yellow-400">
                                          {rec.banRate.toFixed(1)}%
                                        </span>
                                      </span>

                                      <span className="text-gray-500">
                                        WR MAP{" "}
                                        <span className="font-black text-emerald-400">
                                          {rec.mapWinRate.toFixed(1)}%
                                        </span>
                                      </span>

                                      <span className="text-gray-500">
                                        PR MAP{" "}
                                        <span className="font-black text-primary">
                                          {rec.pickRate.toFixed(1)}%
                                        </span>
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* RIGHT: Compact 1-Click Assign Button */}
                            <button
                              type="button"
                              disabled={!canQuickAssign}
                              onClick={() => handleQuickAssign(rec.brawlerId)}
                              className={`h-8 px-2.5 rounded-lg border text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1 shrink-0 disabled:opacity-30 disabled:cursor-not-allowed ${
                                isEnemyView
                                  ? "bg-red-500/15 hover:bg-red-500/25 border-red-500/40 text-red-300"
                                  : "bg-primary/15 hover:bg-primary/25 border-primary/40 text-primary"
                              }`}
                              title={
                                phase === "bans"
                                  ? `Assign to next ${
                                      isEnemyView ? enemyName : localName
                                    } Ban slot`
                                  : `Assign to next ${
                                      isEnemyView ? enemyName : localName
                                    } Pick slot`
                              }
                            >
                              <Plus className="w-3 h-3" />
                              <span>{phase === "bans" ? "BAN" : L("Pick", "ピック")}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}
              </div>
            ) : isCalculating ? (
              <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-12 text-center space-y-2">
                <Loader2 className="w-7 h-7 mx-auto animate-spin text-primary" />
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                  {L("Calculating...", "計算中...")}
                </p>
              </div>
            ) : (
              <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-12 text-center">
                <p className="text-xs font-bold text-gray-400">
                  {L("No data for current filters", "現在の条件に該当するデータがありません")}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BRAWLER SELECT MODAL */}
      <BrawlerSelectModal
        isOpen={modalConfig.isOpen}
        onClose={() => setModalConfig((prev) => ({ ...prev, isOpen: false }))}
        title={modalConfig.title}
        allBrawlers={allBrawlers}
        disabledBrawlerIds={allUsedBrawlerIds}
        currentSelectedId={modalConfig.currentSelectedId}
        onSelect={(brawlerId) => {
          assignToSlot(modalConfig.targetType, modalConfig.index, brawlerId);
          setModalConfig((prev) => ({ ...prev, isOpen: false }));
        }}
      />
    </div>
  );
}
