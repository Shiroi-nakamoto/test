// app/prediction/draft/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Sparkles,
  Ban,
  Swords,
  Shield,
  Layers,
  Calendar,
  Users,
  Trophy,
  Loader2,
  RefreshCw,
  Zap,
} from "lucide-react";

import { Team, getAllTeams, REGIONS } from "@/lib/teams";
import { getAllBrawlers, SimpleBrawler, getBrawlerById } from "@/lib/brawlers";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import type { Map as MapType } from "@/types/brawlers";

import TeamSelector from "@/components/analytics/TeamSelector";
import MapSelector from "@/components/analytics/MapSelector";
import TimeRangeControl, {
  TimeRangeValue,
} from "@/components/analytics/TimeRangeControl";
import BrawlerSelectModal from "@/components/analytics/BrawlerSelectModal";

import {
  calculateDraftRecommendations,
  DraftRecommendation,
} from "@/lib/analytics/draftAssistant";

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

export default function DraftAssistantPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [maps, setMaps] = useState<MapType[]>([]);
  const [allBrawlers, setAllBrawlers] = useState<SimpleBrawler[]>([]);

  // Selection Inputs
  const [localTeam, setLocalTeam] = useState<Team | null>(null);
  const [opponentTeam, setOpponentTeam] = useState<Team | null>(null);
  const [region, setRegion] = useState<string>("ALL");
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRangeValue>(DEFAULT_TIME_RANGE);

  // Bans Slots
  const [localBans, setLocalBans] = useState<(number | null)[]>([null, null, null]);
  const [globalBans, setGlobalBans] = useState<(number | null)[]>([null, null, null, null]);
  const [enemyBans, setEnemyBans] = useState<(number | null)[]>([null, null, null]);

  // Draft Picks Slots
  const [localPicks, setLocalPicks] = useState<(number | null)[]>([null, null, null]);
  const [enemyPicks, setEnemyPicks] = useState<(number | null)[]>([null, null, null]);

  // Interactive Turn state
  const [interactiveMode, setInteractiveMode] = useState(false);
  const [currentPickStep, setCurrentPickStep] = useState<number>(0); // 0 to 5

  // Calculations & Output
  const [recommendations, setRecommendations] = useState<DraftRecommendation[]>([]);
  const [totalAnalyzed, setTotalAnalyzed] = useState<number>(94);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  // Modal State
  const [modalConfig, setModalConfig] = useState<{
    isOpen: boolean;
    title: string;
    targetType: "localBan" | "globalBan" | "enemyBan" | "localPick" | "enemyPick";
    index: number;
    currentSelectedId: number | null;
  }>({
    isOpen: false,
    title: "",
    targetType: "localBan",
    index: 0,
    currentSelectedId: null,
  });

  // 1. Initial Load
  useEffect(() => {
    async function init() {
      setIsInitializing(true);
      const availableTeams = getAllTeams();
      const availableMaps = await getAvailableMaps();
      const brawlerList = getAllBrawlers();

      setTeams(availableTeams);
      setMaps(availableMaps);
      setAllBrawlers(brawlerList);

      if (availableTeams.length >= 2) {
        setLocalTeam(availableTeams[0]);
        setOpponentTeam(availableTeams[1]);
      } else if (availableTeams.length > 0) {
        setLocalTeam(availableTeams[0]);
      }

      if (availableMaps.length > 0) {
        setSelectedMap(availableMaps[0]);
      }

      setIsInitializing(false);
    }
    init();
  }, []);

  // 2. Run Recommendation Analysis
  const runDraftAnalysis = useCallback(async () => {
    if (!localTeam || !opponentTeam) return;

    setIsCalculating(true);
    try {
      const timeParams = {
        days: daysFromRange(timeRange),
        startDate: timeRange.mode === "custom" ? timeRange.startDate : undefined,
        endDate: timeRange.mode === "custom" ? timeRange.endDate : undefined,
      };

      const result = await calculateDraftRecommendations({
        localTeam,
        opponentTeam,
        region,
        mapName: selectedMap?.name || "all",
        timeParams,
        localBans,
        globalBans,
        enemyBans,
        localPicks,
        enemyPicks,
      });

      setRecommendations(result.recommendations);
      setTotalAnalyzed(result.totalAnalyzed);
    } catch (err) {
      console.error("Draft Assistant calculation error:", err);
    } finally {
      setIsCalculating(false);
    }
  }, [
    localTeam,
    opponentTeam,
    region,
    selectedMap,
    timeRange,
    localBans,
    globalBans,
    enemyBans,
    localPicks,
    enemyPicks,
  ]);

  useEffect(() => {
    if (!isInitializing && localTeam && opponentTeam) {
      runDraftAnalysis();
    }
  }, [isInitializing, runDraftAnalysis]);

  // Set of all currently selected brawlers (for disabling in modal)
  const allUsedBrawlerIds = new Set<number>();
  const collectUsed = (arr: (number | null)[]) => {
    arr.forEach((id) => {
      if (id !== null && id > 0) allUsedBrawlerIds.add(id);
    });
  };
  collectUsed(localBans);
  collectUsed(globalBans);
  collectUsed(enemyBans);
  collectUsed(localPicks);
  collectUsed(enemyPicks);

  // Slot Click Handlers
  const openModalForSlot = (
    targetType: "localBan" | "globalBan" | "enemyBan" | "localPick" | "enemyPick",
    index: number,
    title: string,
    currentSelectedId: number | null
  ) => {
    setModalConfig({
      isOpen: true,
      title,
      targetType,
      index,
      currentSelectedId,
    });
  };

  const handleModalSelect = (selectedId: number | null) => {
    const { targetType, index } = modalConfig;

    if (targetType === "localBan") {
      const next = [...localBans];
      next[index] = selectedId;
      setLocalBans(next);
    } else if (targetType === "globalBan") {
      const next = [...globalBans];
      next[index] = selectedId;
      setGlobalBans(next);
    } else if (targetType === "enemyBan") {
      const next = [...enemyBans];
      next[index] = selectedId;
      setEnemyBans(next);
    } else if (targetType === "localPick") {
      const next = [...localPicks];
      next[index] = selectedId;
      setLocalPicks(next);
    } else if (targetType === "enemyPick") {
      const next = [...enemyPicks];
      next[index] = selectedId;
      setEnemyPicks(next);
    }
  };

  // Quick Clear All (Preserves Global Bans)
  const handleResetDraft = () => {
    setLocalBans([null, null, null]);
    setEnemyBans([null, null, null]);
    setLocalPicks([null, null, null]);
    setEnemyPicks([null, null, null]);
  };

  if (isInitializing) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-gray-400 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-red-500" />
        <p className="text-sm font-semibold">Loading Draft Assistant...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500 max-w-[1600px] mx-auto p-2 sm:p-4">
      {/* ============================================================ */}
      {/* HEADER CONTROL BAR (Teams, Region, Map, Time Range)           */}
      {/* ============================================================ */}
      <div className="bg-[#0c1017]/70 border border-white/10 rounded-xl p-4 sm:p-6 backdrop-blur-xl shadow-xl space-y-4 relative z-50">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Local Team */}
          <div>
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-red-400" />
              Your Team (Local)
            </label>
            <TeamSelector
              teams={teams}
              selectedTeam={localTeam}
              onSelectTeam={setLocalTeam}
            />
          </div>

          {/* 2. Opponent Team */}
          <div>
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-purple-400" />
              Opponent Team
            </label>
            <TeamSelector
              teams={teams}
              selectedTeam={opponentTeam}
              onSelectTeam={setOpponentTeam}
            />
          </div>

          {/* 3. Region / Server */}
          <div>
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-red-400" />
              Region / Server
            </label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full h-[56px] px-4 bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 rounded-xl text-white font-bold text-sm focus:outline-none focus:border-red-500/60 transition-all cursor-pointer"
            >
              {REGIONS.map((r) => (
                <option key={r} value={r} className="bg-gray-900 text-white">
                  {r === "ALL" ? "All Regions" : r}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Match Map */}
          <div>
            <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-orange-400" />
              Match Map
            </label>
            <MapSelector
              maps={maps}
              selectedMap={selectedMap}
              onSelectMap={setSelectedMap}
              variant="compact"
            />
          </div>
        </div>

        {/* Bottom Time Range & Reset Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t border-gray-800/80">
          <TimeRangeControl value={timeRange} onChange={setTimeRange} />

          <button
            onClick={handleResetDraft}
            className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700/80 border border-gray-700/50 rounded-xl text-xs font-bold text-gray-300 hover:text-white transition-all ml-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Reset All Bans & Picks
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* BANS SECTION (Local Bans (3), Global Bans (4), Enemy Bans (3)) */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Local Bans (3) */}
        <div className="bg-[#0c1017]/70 border border-red-500/30 rounded-xl p-4 backdrop-blur-xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3 border-b border-red-500/20 pb-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-red-400 flex items-center gap-2">
              <Shield className="w-4 h-4 text-red-400" />
              Local Bans (3)
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
              {localTeam?.name || "LOCAL"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {localBans.map((brawlerId, idx) => {
              const brawler = brawlerId ? getBrawlerById(brawlerId) : null;
              return (
                <button
                  key={`local-ban-${idx}`}
                  onClick={() =>
                    openModalForSlot(
                      "localBan",
                      idx,
                      `Local Ban #${idx + 1} (${localTeam?.name || "LOCAL"})`,
                      brawlerId
                    )
                  }
                  className={`aspect-square rounded-xl border flex flex-col items-center justify-center p-2 relative overflow-hidden transition-all group ${
                    brawler
                      ? "bg-red-900/30 border-red-500/60 shadow-[0_0_15px_rgba(239,68,68,0.2)]"
                      : "bg-black/40 border-white/10 hover:border-red-500/40 hover:bg-red-500/10"
                  }`}
                >
                  {brawler ? (
                    <>
                      <img
                        src={`/brawlers/${brawler.id}.png`}
                        alt={brawler.name}
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            "/brawlers/default.png";
                        }}
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-1 text-center">
                        <span className="text-[9px] font-black uppercase text-white truncate block">
                          {brawler.name}
                        </span>
                      </div>
                    </>
                  ) : (
                    <span className="text-xs font-bold text-gray-400 group-hover:text-gray-300">
                      Empty
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Global Bans (4) */}
        <div className="bg-[#0c1017]/70 border border-white/10 rounded-xl p-4 backdrop-blur-xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-gray-300 flex items-center gap-2">
              <Ban className="w-4 h-4 text-red-500" />
              Global Bans (4)
            </h3>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Banned for both
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {globalBans.map((brawlerId, idx) => {
              const brawler = brawlerId ? getBrawlerById(brawlerId) : null;
              return (
                <button
                  key={`global-ban-${idx}`}
                  onClick={() =>
                    openModalForSlot(
                      "globalBan",
                      idx,
                      `Global Ban #${idx + 1}`,
                      brawlerId
                    )
                  }
                  className={`aspect-square rounded-xl border flex flex-col items-center justify-center p-2 relative overflow-hidden transition-all group ${
                    brawler
                      ? "bg-gray-800 border-red-500/50 shadow-md"
                      : "bg-black/40 border-white/10 hover:border-gray-500 hover:bg-gray-800/40"
                  }`}
                >
                  {brawler ? (
                    <>
                      <img
                        src={`/brawlers/${brawler.id}.png`}
                        alt={brawler.name}
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            "/brawlers/default.png";
                        }}
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-1 text-center">
                        <span className="text-[9px] font-black uppercase text-white truncate block">
                          {brawler.name}
                        </span>
                      </div>
                    </>
                  ) : (
                    <span className="text-xs font-bold text-gray-400 group-hover:text-gray-300">
                      Empty
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Enemy Bans (3) */}
        <div className="bg-[#0c1017]/70 border border-purple-500/30 rounded-xl p-4 backdrop-blur-xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3 border-b border-purple-500/20 pb-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-purple-400 flex items-center gap-2">
              <Swords className="w-4 h-4 text-purple-400" />
              Enemy Bans (3)
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
              {opponentTeam?.name || "ENEMY"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {enemyBans.map((brawlerId, idx) => {
              const brawler = brawlerId ? getBrawlerById(brawlerId) : null;
              return (
                <button
                  key={`enemy-ban-${idx}`}
                  onClick={() =>
                    openModalForSlot(
                      "enemyBan",
                      idx,
                      `Enemy Ban #${idx + 1} (${opponentTeam?.name || "ENEMY"})`,
                      brawlerId
                    )
                  }
                  className={`aspect-square rounded-xl border flex flex-col items-center justify-center p-2 relative overflow-hidden transition-all group ${
                    brawler
                      ? "bg-purple-900/30 border-purple-500/60 shadow-[0_0_15px_rgba(168,85,247,0.2)]"
                      : "bg-black/40 border-white/10 hover:border-purple-500/40 hover:bg-purple-500/10"
                  }`}
                >
                  {brawler ? (
                    <>
                      <img
                        src={`/brawlers/${brawler.id}.png`}
                        alt={brawler.name}
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            "/brawlers/default.png";
                        }}
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-1 text-center">
                        <span className="text-[9px] font-black uppercase text-white truncate block">
                          {brawler.name}
                        </span>
                      </div>
                    </>
                  ) : (
                    <span className="text-xs font-bold text-gray-400 group-hover:text-gray-300">
                      Empty
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* BOTTOM SECTION: Left (Draft Picks) | Right (AI Recommendations) */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* LEFT COLUMN: DRAFT PICKS (5 Cols on XL) */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-[#0c1017]/70 border border-white/10 rounded-xl p-6 backdrop-blur-xl shadow-xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Swords className="w-4 h-4 text-red-500" />
                Draft Picks
              </h3>

              <button
                onClick={() => setInteractiveMode((prev) => !prev)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all border ${
                  interactiveMode
                    ? "bg-gradient-to-r from-red-600 to-orange-600 text-white border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.3)]"
                    : "bg-white/5 text-gray-300 border-white/10 hover:text-white"
                }`}
              >
                Interactive Draft
              </button>
            </div>

            {/* Local Team Picks */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {localTeam?.name || "TH"} (Picks)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {localPicks.map((brawlerId, idx) => {
                  const brawler = brawlerId ? getBrawlerById(brawlerId) : null;
                  return (
                    <button
                      key={`local-pick-${idx}`}
                      onClick={() =>
                        openModalForSlot(
                          "localPick",
                          idx,
                          `${localTeam?.name || "LOCAL"} Pick #${idx + 1}`,
                          brawlerId
                        )
                      }
                      className={`h-36 rounded-xl border flex flex-col items-center justify-center p-2 relative overflow-hidden transition-all group ${
                        brawler
                          ? "bg-red-950/40 border-red-500/60 shadow-[0_0_20px_rgba(239,68,68,0.2)]"
                          : "bg-black/50 border-white/10 hover:border-red-500/50 hover:bg-red-500/10"
                      }`}
                    >
                      {brawler ? (
                        <>
                          <img
                            src={`/brawlers/${brawler.id}.png`}
                            alt={brawler.name}
                            className="w-20 h-20 object-cover rounded-lg mb-1"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src =
                                "/brawlers/default.png";
                            }}
                          />
                          <span className="text-[10px] font-black uppercase text-white tracking-wider truncate max-w-full">
                            {brawler.name}
                          </span>
                        </>
                      ) : (
                        <div className="text-center">
                          <span className="text-xs font-bold text-gray-400 group-hover:text-gray-300 block mb-1">
                            Empty
                          </span>
                          <span className="text-[9px] font-black uppercase tracking-widest text-gray-500">
                            PICK {idx + 1}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Enemy Team Picks */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  {opponentTeam?.name || "HMB"} (Picks)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {enemyPicks.map((brawlerId, idx) => {
                  const brawler = brawlerId ? getBrawlerById(brawlerId) : null;
                  return (
                    <button
                      key={`enemy-pick-${idx}`}
                      onClick={() =>
                        openModalForSlot(
                          "enemyPick",
                          idx,
                          `${opponentTeam?.name || "ENEMY"} Pick #${idx + 1}`,
                          brawlerId
                        )
                      }
                      className={`h-36 rounded-xl border flex flex-col items-center justify-center p-2 relative overflow-hidden transition-all group ${
                        brawler
                          ? "bg-purple-950/40 border-purple-500/60 shadow-[0_0_20px_rgba(168,85,247,0.2)]"
                          : "bg-black/50 border-white/10 hover:border-purple-500/50 hover:bg-purple-500/10"
                      }`}
                    >
                      {brawler ? (
                        <>
                          <img
                            src={`/brawlers/${brawler.id}.png`}
                            alt={brawler.name}
                            className="w-20 h-20 object-cover rounded-lg mb-1"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src =
                                "/brawlers/default.png";
                            }}
                          />
                          <span className="text-[10px] font-black uppercase text-white tracking-wider truncate max-w-full">
                            {brawler.name}
                          </span>
                        </>
                      ) : (
                        <div className="text-center">
                          <span className="text-xs font-bold text-gray-400 group-hover:text-gray-300 block mb-1">
                            Empty
                          </span>
                          <span className="text-[9px] font-black uppercase tracking-widest text-gray-500">
                            RIVAL {idx + 1}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: AI RECOMMENDATIONS (7 Cols on XL) */}
        <div className="xl:col-span-7">
          <div className="bg-[#0c1017]/70 border border-white/10 rounded-xl p-6 backdrop-blur-xl shadow-xl space-y-6 h-full flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-red-500" />
                  AI Recommendations
                </h3>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                  Excluding active bans & picks • {totalAnalyzed} Analyzed Brawlers
                </p>
              </div>

              {isCalculating && (
                <div className="flex items-center gap-2 text-xs font-bold text-red-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Calculating optimal draft...
                </div>
              )}
            </div>

            {/* Recommendations List */}
            <div
              className="space-y-3 flex-1 overflow-y-auto max-h-[680px] min-h-[400px] pr-1 touch-pan-y overscroll-contain"
              onWheel={(e) => e.stopPropagation()}
            >
              {recommendations.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
                  <Sparkles className="w-8 h-8 opacity-40 text-red-500" />
                  <p className="text-sm font-semibold">
                    No recommendations available for current criteria.
                  </p>
                </div>
              ) : (
                recommendations.slice(0, 30).map((rec) => {
                  const isTop1 = rec.rank === 1;
                  const isTop2 = rec.rank === 2;
                  const isTop3 = rec.rank === 3;

                  return (
                    <div
                      key={rec.brawlerId}
                      className={`p-4 rounded-xl border flex items-center justify-between gap-4 transition-all duration-300 ${
                        isTop1
                          ? "bg-gradient-to-r from-red-950/40 via-[#0c1017] to-[#0c1017]/90 border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.15)]"
                          : isTop2
                          ? "bg-gradient-to-r from-orange-950/30 via-[#0c1017] to-[#0c1017]/90 border-orange-500/40"
                          : isTop3
                          ? "bg-gradient-to-r from-yellow-950/20 via-[#0c1017] to-[#0c1017]/90 border-yellow-500/30"
                          : "bg-black/30 border-white/10 hover:border-white/20"
                      }`}
                    >
                      {/* Left: Rank Badge + Brawler Avatar + Info */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        {/* Rank Badge */}
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0 border ${
                            isTop1
                              ? "bg-gradient-to-br from-amber-400 to-yellow-600 text-black border-amber-300 shadow-md"
                              : isTop2
                              ? "bg-gradient-to-br from-gray-300 to-gray-500 text-black border-gray-200"
                              : isTop3
                              ? "bg-gradient-to-br from-amber-600 to-amber-800 text-white border-amber-500"
                              : "bg-gray-800 text-gray-400 border-gray-700"
                          }`}
                        >
                          #{rec.rank}
                        </div>

                        {/* Brawler Icon */}
                        <div className="w-12 h-12 rounded-2xl overflow-hidden bg-black/50 shrink-0 border border-gray-700/60">
                          <img
                            src={`/brawlers/${rec.brawlerId}.png`}
                            alt={rec.brawlerName}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src =
                                "/brawlers/default.png";
                            }}
                          />
                        </div>

                        {/* Name & Reason */}
                        <div className="min-w-0">
                          <h4 className="text-sm font-black text-white uppercase tracking-wide truncate">
                            {rec.brawlerName}
                          </h4>
                          <p className="text-xs text-gray-300 leading-snug mt-0.5 line-clamp-2">
                            {rec.reason}
                          </p>
                        </div>
                      </div>

                      {/* Right: Sub-stats & AI Score Pill */}
                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right hidden sm:block">
                          <div className="text-[11px] font-bold text-gray-400">
                            Pick Rate:{" "}
                            <span className="text-red-400">
                              {rec.pickRate}%
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-gray-400">
                            Map WR:{" "}
                            <span className="text-green-400">
                              {rec.mapWinRate}%
                            </span>
                          </div>
                        </div>

                        {/* AI Score Pill */}
                        <div className="px-3 py-1.5 rounded-2xl bg-black/60 border border-red-500/40 flex flex-col items-center justify-center min-w-[76px] shadow-[0_0_12px_rgba(239,68,68,0.2)]">
                          <span className="text-sm font-black text-red-400 leading-none">
                            {rec.aiScore}
                          </span>
                          <span className="text-[8px] font-extrabold uppercase tracking-widest text-gray-400 leading-none mt-1">
                            AI SCORE
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* BRAWLER SELECT MODAL */}
      <BrawlerSelectModal
        isOpen={modalConfig.isOpen}
        onClose={() =>
          setModalConfig((prev) => ({ ...prev, isOpen: false }))
        }
        title={modalConfig.title}
        allBrawlers={allBrawlers}
        disabledBrawlerIds={allUsedBrawlerIds}
        currentSelectedId={modalConfig.currentSelectedId}
        onSelect={handleModalSelect}
      />
    </div>
  );
}

// update v1.1
