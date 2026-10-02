"use client";

import { useState, useRef, useEffect } from "react";
import { Search, X, User, Users, ChevronDown } from "lucide-react";
import type { Player } from "@/lib/teams";

interface PlayerSelectorProps {
  players: Player[];
  selectedPlayers: Player[];
  onTogglePlayer: (player: Player) => void;
  maxPlayers?: number;
  minPlayers?: number;
}

const REGION_COLORS: Record<string, string> = {
  EMEA: "text-blue-400 bg-blue-400/10",
  NA: "text-green-400 bg-green-400/10",
  SA: "text-yellow-400 bg-yellow-400/10",
  APAC: "text-purple-400 bg-purple-400/10",
};

export default function PlayerSelector({
  players,
  selectedPlayers,
  onTogglePlayer,
  maxPlayers = 3,
  minPlayers = 2,
}: PlayerSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  // Ferme le dropdown en cliquant en dehors
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedTags = new Set(selectedPlayers.map((p) => p.TAG));

  const filtered = players.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.NAME.toLowerCase().includes(q) ||
      p.TAG.toLowerCase().includes(q) ||
      p.TEAM.toLowerCase().includes(q)
    );
  });

  const canAdd = selectedPlayers.length < maxPlayers;

  return (
    <div ref={ref} className="relative w-full">
      {/* Selected players chips */}
      <div className="flex flex-wrap gap-1.5 mb-2 min-h-[28px]">
        {selectedPlayers.length === 0 ? (
          <span className="text-xs text-gray-600 italic">
            Select {minPlayers}–{maxPlayers} players
          </span>
        ) : (
          selectedPlayers.map((p) => (
            <span
              key={p.TAG}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/20 border border-primary/30 text-primary text-xs font-bold"
            >
              {p.NAME}
              <button
                onClick={() => onTogglePlayer(p)}
                className="hover:text-red-400 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))
        )}
      </div>

      {/* Trigger button */}
      <button
        onClick={() => setIsOpen((v) => !v)}
        className={`flex items-center justify-between w-full px-3 py-2.5 rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border transition-all duration-200 ${
          selectedPlayers.length >= minPlayers
            ? "border-green-500/40 hover:border-green-500/60"
            : "border-gray-700/50 hover:border-primary/50"
        }`}
      >
        <div className="flex items-center gap-2 text-sm">
          <Users
            className={`w-4 h-4 ${selectedPlayers.length >= minPlayers ? "text-green-400" : "text-primary"}`}
          />
          <span
            className={
              selectedPlayers.length >= minPlayers
                ? "text-green-400 font-bold"
                : "text-gray-400"
            }
          >
            {selectedPlayers.length === 0
              ? "Search players…"
              : selectedPlayers.length >= minPlayers
                ? `✓ ${selectedPlayers.length} player${selectedPlayers.length > 1 ? "s" : ""} ready`
                : `${selectedPlayers.length} / ${minPlayers} minimum`}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 rounded-xl bg-gradient-to-b from-gray-900 to-gray-950 border border-gray-700/50 shadow-2xl overflow-hidden">
          {/* Search */}
          <div className="p-3 border-b border-gray-800">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                autoFocus
                type="text"
                placeholder="Name, tag or team…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* List */}
          <div className="max-h-72 overflow-y-auto custom-scrollbar">
            {filtered.length === 0 ? (
              <div className="py-6 text-center text-sm text-gray-500">
                No player found
              </div>
            ) : (
              filtered.map((player) => {
                const isSelected = selectedTags.has(player.TAG);
                const isDisabled = !isSelected && !canAdd;
                const regionClass =
                  REGION_COLORS[player.REGION] ??
                  "text-gray-400 bg-gray-400/10";

                return (
                  <button
                    key={player.TAG}
                    disabled={isDisabled}
                    onClick={() => {
                      onTogglePlayer(player);
                      if (!isSelected) {
                        const newCount = selectedPlayers.length + 1;
                        // Ferme le dropdown dès qu'on atteint le minimum requis (2)
                        // L'utilisateur peut rouvrir pour ajouter un 3ème joueur
                        if (newCount >= minPlayers) {
                          setIsOpen(false);
                        }
                      }
                    }}
                    className={`
                      w-full flex items-center justify-between px-4 py-2.5 text-left transition-all
                      ${
                        isSelected
                          ? "bg-primary/15 border-l-2 border-primary"
                          : isDisabled
                            ? "opacity-40 cursor-not-allowed"
                            : "hover:bg-gray-800/60"
                      }
                    `}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${isSelected ? "bg-primary/30" : "bg-gray-700/50"}`}
                      >
                        <User
                          className={`w-3.5 h-3.5 ${isSelected ? "text-primary" : "text-gray-400"}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-bold truncate ${isSelected ? "text-primary" : "text-white"}`}
                        >
                          {player.NAME}
                        </div>
                        <div className="text-xs text-gray-500 font-mono truncate">
                          #{player.TAG}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                      <span className="text-xs text-gray-500 truncate max-w-[80px]">
                        {player.TEAM}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${regionClass}`}
                      >
                        {player.REGION}
                      </span>
                      {isSelected && (
                        <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                          <X className="w-2.5 h-2.5 text-black" />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-gray-800 flex items-center justify-between">
            <span className="text-xs text-gray-500">
              {filtered.length} player{filtered.length !== 1 ? "s" : ""}
            </span>
            <span
              className={`text-xs font-bold ${
                selectedPlayers.length >= minPlayers
                  ? "text-green-400"
                  : "text-yellow-500"
              }`}
            >
              {selectedPlayers.length >= minPlayers
                ? selectedPlayers.length < maxPlayers
                  ? `✓ Ready — or add a ${selectedPlayers.length + 1}rd`
                  : `✓ Ready (${selectedPlayers.length} selected)`
                : `Select at least ${minPlayers - selectedPlayers.length} more`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// update v1.1
