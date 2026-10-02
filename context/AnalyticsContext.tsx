"use client";

import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
  useMemo,
} from "react";
import type { SimpleBrawler } from "@/components/analytics/BrawlerSelector";
import type { Map } from "@/types/brawlers";
import { getStoredCode } from "@/lib/auth";

interface AnalyticsFilters {
  // Selected brawlers
  selectedBrawlers: SimpleBrawler[];
  setSelectedBrawlers: (brawlers: SimpleBrawler[]) => void;

  // Selected map
  selectedMap: Map | null;
  setSelectedMap: (map: Map | null) => void;

  // Period settings
  periodMode: "all" | "days" | "custom";
  setPeriodMode: (mode: "all" | "days" | "custom") => void;

  selectedPeriod: number | undefined;
  setSelectedPeriod: (period: number | undefined) => void;

  customStartDate: string;
  setCustomStartDate: (date: string) => void;

  customEndDate: string;
  setCustomEndDate: (date: string) => void;

  // Region settings
  selectedRegion: string;
  setSelectedRegion: (region: string) => void;

  // Map Visibility settings
  hiddenMaps: string[];
  toggleMapVisibility: (mapId: string) => void;

  isInitialized: boolean;
  gameMode: "game" | "set";
  setGameMode: (mode: "game" | "set") => void;
}

const AnalyticsContext = createContext<AnalyticsFilters | undefined>(undefined);

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const [selectedBrawlers, setSelectedBrawlers] = useState<SimpleBrawler[]>([]);
  const [selectedMap, setSelectedMap] = useState<Map | null>(null);
  const [periodMode, setPeriodMode] = useState<"all" | "days" | "custom">(
    "all",
  );
  const [selectedPeriod, setSelectedPeriod] = useState<number | undefined>(
    undefined,
  );
  const [customStartDate, setCustomStartDate] = useState<string>("");
  const [customEndDate, setCustomEndDate] = useState<string>("");
  const [selectedRegion, setSelectedRegion] = useState<string>("ALL");
  const [hiddenMaps, setHiddenMaps] = useState<string[]>([]);
  const [gameMode, setGameMode] = useState<"game" | "set">("game");
  const [isInitialized, setIsInitialized] = useState(false);

  const storageKey = useMemo(() => {
    const code = getStoredCode();
    return code ? `analytics_filters_${code}` : "analytics_filters";
  }, []);

  // Load from localStorage on mount
  useEffect(() => {
    const savedFilters = localStorage.getItem(storageKey);
    if (savedFilters) {
      try {
        const parsed = JSON.parse(savedFilters);
        // Important: we just set what we found. If something is missing, it stays null/default.
        if (parsed.selectedBrawlers) {
          setSelectedBrawlers(parsed.selectedBrawlers);
        } else if (parsed.selectedBrawler) {
          // Backward compatibility
          setSelectedBrawlers([parsed.selectedBrawler]);
        }

        if (parsed.selectedMap) setSelectedMap(parsed.selectedMap);
        if (parsed.periodMode) setPeriodMode(parsed.periodMode);
        if (parsed.selectedPeriod) setSelectedPeriod(parsed.selectedPeriod);
        if (parsed.customStartDate) setCustomStartDate(parsed.customStartDate);
        if (parsed.customEndDate) setCustomEndDate(parsed.customEndDate);
        if (parsed.selectedRegion) setSelectedRegion(parsed.selectedRegion);
        if (parsed.hiddenMaps) setHiddenMaps(parsed.hiddenMaps);
        if (parsed.gameMode === "game" || parsed.gameMode === "set")
          setGameMode(parsed.gameMode);
      } catch (e) {
        console.error("Failed to parse saved analytics filters", e);
      }
    }
    setIsInitialized(true);
  }, [storageKey]);

  const toggleMapVisibility = (mapId: string) => {
    setHiddenMaps((prev) => {
      if (prev.includes(mapId)) {
        return prev.filter((id) => id !== mapId);
      } else {
        return [...prev, mapId];
      }
    });
  };

  // Save to localStorage when filters change
  useEffect(() => {
    if (!isInitialized) return;

    const filtersToSave = {
      selectedBrawlers,
      selectedMap,
      periodMode,
      selectedPeriod,
      customStartDate,
      customEndDate,
      selectedRegion,
      hiddenMaps,
      gameMode,
    };
    localStorage.setItem(storageKey, JSON.stringify(filtersToSave));
  }, [
    selectedBrawlers,
    selectedMap,
    periodMode,
    selectedPeriod,
    customStartDate,
    customEndDate,
    selectedRegion,
    hiddenMaps,
    gameMode,
    isInitialized,
    storageKey,
  ]);

  return (
    <AnalyticsContext.Provider
      value={{
        selectedBrawlers,
        setSelectedBrawlers,
        selectedMap,
        setSelectedMap,
        periodMode,
        setPeriodMode,
        selectedPeriod,
        setSelectedPeriod,
        customStartDate,
        setCustomStartDate,
        customEndDate,
        setCustomEndDate,
        selectedRegion,
        setSelectedRegion,
        hiddenMaps,
        toggleMapVisibility,
        isInitialized,
        gameMode,
        setGameMode,
      }}
    >
      {children}
    </AnalyticsContext.Provider>
  );
}

export function useAnalyticsFilters() {
  const context = useContext(AnalyticsContext);
  if (context === undefined) {
    throw new Error(
      "useAnalyticsFilters must be used within an AnalyticsProvider",
    );
  }
  return context;
}

// update v1.1
