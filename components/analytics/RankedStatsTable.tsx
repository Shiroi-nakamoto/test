"use client";

import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MatchupStats } from "@/types/brawlers";

interface RankedStatsTableProps {
  data: MatchupStats[];
  itemsPerPage?: number;
  totalGamesForPickRate?: number;
  isLoading?: boolean;
  emptyLabel?: string;
  isPairs?: boolean;
  gamesLabel?: string;
  startIndexOffset?: number;
  hidePagination?: boolean;
}

function getWinRateColor(rate: number) {
  if (rate >= 60) return "text-green-400";
  if (rate >= 50) return "text-yellow-400";
  if (rate >= 40) return "text-orange-400";
  return "text-red-400";
}

export default function RankedStatsTable({
  data,
  itemsPerPage = 15,
  totalGamesForPickRate,
  isLoading = false,
  emptyLabel = "No data available for this selection",
  isPairs = false,
  gamesLabel = "GAMES",
  startIndexOffset = 0,
  hidePagination = false,
}: RankedStatsTableProps) {
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [data.length]);

  const totalPages = Math.max(1, Math.ceil(data.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginated = data.slice(startIndex, startIndex + itemsPerPage);

  const hasPickRate = totalGamesForPickRate !== undefined && totalGamesForPickRate > 0;
  
  // Number column widened + column gap for breathing room:
  let gridCols = "";
  if (isPairs) {
    gridCols = "28px minmax(50px, 1.5fr) minmax(32px, 1fr) minmax(24px, 0.8fr) minmax(32px, 0.9fr)";
  } else if (hasPickRate) {
    gridCols = "28px minmax(50px, 2fr) minmax(32px, 1fr) minmax(24px, 0.8fr) minmax(32px, 0.9fr) minmax(32px, 0.9fr)";
  } else {
    gridCols = "28px minmax(50px, 2fr) minmax(32px, 1fr) minmax(24px, 0.8fr) minmax(32px, 0.9fr)";
  }

  const gridStyle = {
    display: "grid",
    gridTemplateColumns: gridCols,
    columnGap: "6px",
  };

  if (isLoading) {
    return (
      <div className="space-y-1.5">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-9 bg-gray-800/40 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col h-full relative flex-1">
      {/* Cabecera */}
      <div
        style={gridStyle}
        className="items-center px-1.5 pb-2 border-b border-gray-700/50 text-[10px] font-black text-gray-500 uppercase tracking-widest"
      >
        <span className="text-right pr-1 w-full">#</span>
        <span>{isPairs ? "Pair" : "Brawler"}</span>
        <span className="text-center">{gamesLabel}</span>
        <span className="text-center">Win</span>
        <span className="text-center">WR</span>
        {hasPickRate && <span className="text-center">PR</span>}
      </div>

      {/* Filas */}
      <div className="divide-y divide-gray-800/30">
        {paginated.length > 0 ? (
          <>
            {paginated.map((item, idx) => {
              const icons =
                item.brawlerIds && item.brawlerIds.length > 0
                  ? item.brawlerIds
                  : [item.brawlerId];
              const pickRate = totalGamesForPickRate
                ? (item.games / totalGamesForPickRate) * 100
                : undefined;
              const actualIndex = startIndex + idx + 1 + startIndexOffset;

              return (
                <div
                  key={item.brawlerName}
                  style={gridStyle}
                  className="items-center py-1 text-[10px] sm:text-xs font-bold hover:bg-white/5 transition-colors rounded-lg border border-transparent hover:border-white/10"
                >
                  <span className="text-gray-500 font-black pr-1 opacity-50 w-full text-right flex-shrink-0">
                    {actualIndex}
                  </span>

                  <div className="flex items-center gap-1 min-w-0">
                    <div className={`flex flex-shrink-0 ${isPairs ? 'items-center gap-1' : '-space-x-1.5'}`}>
                      {icons.map((id, i) => (
                        <div key={i} className="flex items-center gap-1">
                          {isPairs && i > 0 && <span className="text-[10px] text-gray-500 font-bold">+</span>}
                          <div
                            className="w-6 h-6 rounded-md bg-primary/15 border border-primary/20 overflow-hidden ring-1 ring-gray-950"
                          >
                            <img
                              src={`/brawlers/${id}.png`}
                              alt=""
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src =
                                  "/brawlers/default.png";
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    {!isPairs && (
                      <span className="truncate text-[11px] font-bold text-white">
                        {item.brawlerName}
                      </span>
                    )}
                  </div>

                  <span className="text-center text-[11px] text-gray-300 font-medium">
                    {item.games.toLocaleString()}
                  </span>
                  <span className="text-center text-[11px] text-gray-300 font-medium">
                    {item.wins}
                  </span>
                  <span
                    className={`text-center text-[11px] font-bold ${getWinRateColor(item.winRate)}`}
                  >
                    {item.winRate.toFixed(1)}%
                  </span>
                  {hasPickRate && (
                    <span className="text-center text-[11px] text-gray-400 font-medium">
                      {pickRate !== undefined ? `${pickRate.toFixed(1)}%` : ""}
                    </span>
                  )}
                </div>
              );
            })}
            {/* Rellenar filas vacías para mantener proporciones fijas (15 filas en total) */}
            {itemsPerPage > paginated.length &&
              [...Array(itemsPerPage - paginated.length)].map((_, i) => (
                <div
                  key={`empty-${i}`}
                  style={gridStyle}
                  className="items-center py-1 px-1.5 opacity-0 pointer-events-none select-none"
                  aria-hidden="true"
                >
                  <span className="text-[10px] font-mono">0</span>
                  <div className="flex gap-2 items-center">
                    <div className="w-6 h-6 rounded-md bg-transparent" />
                    <span className="text-[11px]">&nbsp;</span>
                  </div>
                  <span className="text-[11px]">&nbsp;</span>
                  <span className="text-[11px]">&nbsp;</span>
                  <span className="text-[11px]">&nbsp;</span>
                  {hasPickRate && <span className="text-[11px]">&nbsp;</span>}
                </div>
              ))}
          </>
        ) : (
          <div className="py-10 text-center text-gray-500 text-xs italic">
            {emptyLabel}
          </div>
        )}
      </div>

      {/* Paginación */}
      {!hidePagination && (
        <div className="mt-3 pt-3 border-t border-gray-700/30 flex items-center justify-between">
          <div className="text-[10px] text-gray-500 font-mono">
            {data.length === 0 ? "0" : startIndex + 1}-{Math.min(startIndex + itemsPerPage, data.length)} /{" "}
            {data.length}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-gray-400" />
            </button>
            <span className="text-[10px] font-bold text-gray-300">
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
  );
}

// update v1.1
