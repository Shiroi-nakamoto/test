// components/analytics/BrawlerSelectModal.tsx
"use client";

import { useState, useEffect } from "react";
import { Search, X, Trash2 } from "lucide-react";
import { SimpleBrawler } from "@/lib/brawlers";
import { useTranslation } from "@/lib/i18n";

interface BrawlerSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  allBrawlers: SimpleBrawler[];
  disabledBrawlerIds: Set<number>;
  currentSelectedId: number | null;
  onSelect: (brawlerId: number | null) => void;
}

export default function BrawlerSelectModal({
  isOpen,
  onClose,
  title,
  allBrawlers,
  disabledBrawlerIds,
  currentSelectedId,
  onSelect,
}: BrawlerSelectModalProps) {
  const { L } = useTranslation();
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (isOpen) {
      setSearchTerm("");
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredBrawlers = allBrawlers.filter((b) =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-2xl bg-gray-900 border border-gray-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onWheel={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between bg-black/40">
          <div>
            <h3 className="text-lg font-black text-white uppercase tracking-wide">
              {title}
            </h3>
            <p className="text-xs text-gray-400">
              {L("Select a brawler for this draft slot", "このスロットに配置するキャラクターを選択")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {currentSelectedId !== null && (
              <button
                onClick={() => {
                  onSelect(null);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-xl text-xs font-bold transition-all border border-red-500/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {L("Clear Slot", "スロットをクリア")}
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-white rounded-xl hover:bg-gray-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="p-4 border-b border-gray-800/80 bg-gray-900/60">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder={L("Search brawler name...", "キャラクター名で検索...")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
              className="w-full pl-10 pr-4 py-2.5 bg-black/50 border border-gray-700/60 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-red-500/60 transition-all"
            />
          </div>
        </div>

        {/* Brawler Grid */}
        <div className="p-6 overflow-y-auto max-h-[60vh] grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 min-h-[300px] content-start items-start touch-pan-y overscroll-contain">
          {filteredBrawlers.map((brawler) => {
            const isDisabled =
              disabledBrawlerIds.has(brawler.id) &&
              brawler.id !== currentSelectedId;
            const isSelected = brawler.id === currentSelectedId;

            return (
              <button
                key={brawler.id}
                disabled={isDisabled}
                onClick={() => {
                  onSelect(brawler.id);
                  onClose();
                }}
                className={`group flex flex-col items-center p-2 rounded-2xl border transition-all duration-200 relative h-auto self-start ${
                  isSelected
                    ? "bg-red-500/20 border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.4)] scale-105"
                    : isDisabled
                    ? "opacity-30 grayscale cursor-not-allowed border-transparent"
                    : "bg-gray-800/50 hover:bg-gray-800 border-gray-700/50 hover:border-gray-600 hover:scale-105"
                }`}
              >
                <div className="relative w-12 h-12 rounded-xl overflow-hidden mb-1.5 bg-black/40">
                  <img
                    src={`/brawlers/${brawler.id}.png`}
                    alt={brawler.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        "/brawlers/default.png";
                    }}
                  />
                </div>
                <span className="text-[10px] font-extrabold uppercase tracking-tight text-gray-300 group-hover:text-white truncate max-w-full text-center">
                  {brawler.name}
                </span>

                {isDisabled && (
                  <span className="absolute top-1 right-1 px-1 py-0.5 bg-black/80 text-[8px] text-gray-400 font-bold rounded">
                    {L("USED", "使用済")}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// update v1.1
