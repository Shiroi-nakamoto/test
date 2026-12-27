"use client";

import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MatchupStats } from "@/types/brawlers";
import { useTranslation } from "@/lib/i18n";

interface RankedStatsTableProps {
  data: MatchupStats[];
  itemsPerPage?: number;
  totalGamesForPickRate?: number;
  isLoading?: boolean;
  emptyLabel?: string;
  isPairs?: boolean;
  isBans?: boolean;
  showBanRate?: boolean;
  gamesLabel?: string;
  startIndexOffset?: number;
  hidePagination?: boolean;
  hidePickRate?: boolean;
}

function getWinRateColor(rate: number) {
  if (rate >= 60) return "text-green-400";
  if (rate >= 50) return "text-yellow-400";
  if (rate >= 40) return "text-orange-400";
  return "text-red-400";
}

function getBanRateColor(rate: number) {
  if (rate >= 40) return "text-red-400";
  if (rate >= 20) return "text-orange-400";
  return "text-gray-300";
}

export default function RankedStatsTable({
  data,
  itemsPerPage = 15,
  totalGamesForPickRate,
  isLoading = false,
  emptyLabel,
  isPairs = false,
  isBans = false,
  showBanRate = false,
  gamesLabel = "GAMES",
  startIndexOffset = 0,
  hidePagination = false,
  hidePickRate = false,
}: RankedStatsTableProps) {
  const { t, language } = useTranslation();
  const resolvedEmptyLabel = emptyLabel ?? t("common.noData");
  const resolvedGamesLabel =
    language === "ja"
      ? gamesLabel.toUpperCase() === "SETS"
        ? "セット"
        : "試合"
      : gamesLabel;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [data.length]);

  const totalPages = Math.max(1, Math.ceil(data.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginated = data.slice(startIndex, startIndex + itemsPerPage);

  const hasPickRate = !hidePickRate && totalGamesForPickRate !== undefined && totalGamesForPickRate > 0;
  
  // Proporciones de columnas limpias y estables
  let gridCols = "";
  if (isBans) {
    // Para bans: # | Brawler | BANS | WR
    gridCols = "22px 1fr 42px 50px";
  } else if (isPairs) {
    gridCols = "22px 1fr 34px 28px 50px";
  } else if (hasPickRate) {
    gridCols = "22px 1fr 34px 28px 48px 36px";
  } else {
    gridCols = "22px 1fr 34px 28px 52px";
  }

  const gridStyle = {
    display: "grid",
    gridTemplateColumns: gridCols,
    columnGap: "6px",
  };

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-9 bg-gray-800/40 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col h-full relative flex-1 justify-between">
      {/* Cabecera */}
      <div
        style={gridStyle}
        className="items-center px-1.5 pb-2.5 border-b border-gray-700/50 text-[10px] font-black text-gray-500 uppercase tracking-widest"
      >
        <span className="text-right pr-0.5 w-full">#</span>
        <span>{isPairs ? (language === "ja" ? "デュオ" : "Pair") : t("common.brawler")}</span>
        {isBans ? (
          <>
            <span className="text-center">BAN</span>
            <span className="text-right pr-0.5">{showBanRate ? (language === "ja" ? "BAN率" : "BR") : (language === "ja" ? "勝率" : "WR")}</span>
          </>
        ) : (
          <>
            <span className="text-center">{resolvedGamesLabel}</span>
            <span className="text-center pl-1.5">{t("common.win")}</span>
            <span className="text-right pr-0.5">{language === "ja" ? "勝率" : "WR"}</span>
            {hasPickRate && <span className="text-center">{language === "ja" ? "採用" : "PR"}</span>}
          </>
        )}
      </div>

      {/* Filas con interlineado holgado (chill) distribuidas equitativamente */}
      <div className="flex-1 flex flex-col justify-around py-1 divide-y divide-gray-800/30">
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
                  key={item.brawlerName + idx}
                  style={gridStyle}
                  className="items-center py-1.5 text-[10px] sm:text-xs font-bold hover:bg-white/5 transition-colors rounded-lg border border-transparent hover:border-white/10"
                >
                  <span className="text-gray-500 font-black pr-0.5 opacity-50 w-full text-right flex-shrink-0 text-[10px]">
                    {actualIndex}
                  </span>

                  <div className="flex items-center gap-2 min-w-0 pr-0.5">
                    <div className={`flex flex-shrink-0 ${isPairs ? 'items-center gap-1' : '-space-x-1.5'}`}>
                      {icons.map((id, i) => (
                        <div key={i} className="flex items-center gap-1">
                          {isPairs && i > 0 && <span className="text-[10px] text-gray-500 font-bold">+</span>}
                          <div
                            className="w-6 h-6 rounded-md bg-primary/15 border border-primary/20 overflow-hidden ring-1 ring-gray-950 flex-shrink-0"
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
                      <span className="truncate text-[11px] font-bold text-white uppercase tracking-tight">
                        {item.brawlerName}
                      </span>
                    )}
                  </div>

                  {isBans ? (
                    <>
                      <span className="text-center text-[11px] text-gray-200 font-bold">
                        {item.games.toLocaleString()}
                      </span>
                      {showBanRate ? (
                        <span className={`text-right pr-0.5 text-[11px] font-black tabular-nums ${getBanRateColor(item.banRate ?? 0)}`}>
                          {(item.banRate ?? 0).toFixed(1)}%
                        </span>
                      ) : (
                        <span className={`text-right pr-0.5 text-[11px] font-black tabular-nums ${getWinRateColor(item.winRate)}`}>
                          {item.winRate.toFixed(1)}%
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="text-center text-[11px] text-gray-300 font-medium">
                        {item.games.toLocaleString()}
                      </span>
                      <span className="text-center text-[11px] text-gray-300 font-medium">
                        {item.wins}
                      </span>
                      <span
                        className={`text-right pr-0.5 text-[11px] font-black tabular-nums whitespace-nowrap ${getWinRateColor(item.winRate)}`}
                      >
                        {item.winRate.toFixed(1)}%
                      </span>
                      {hasPickRate && (
                        <span className="text-center text-[11px] text-gray-400 font-medium tabular-nums">
                          {pickRate !== undefined ? `${pickRate.toFixed(1)}%` : ""}
                        </span>
                      )}
                    </>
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
                  className="items-center py-1.5 opacity-10 pointer-events-none"
                >
                  <span className="text-right pr-0.5 text-gray-600 font-mono text-[10px]">
                    {startIndex + paginated.length + i + 1 + startIndexOffset}
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-gray-800 border border-gray-700/50" />
                    <span className="text-gray-600 text-[10px]">---</span>
                  </div>
                  <span className="text-center text-gray-700 font-mono text-[10px]">-</span>
                  <span className="text-right pr-0.5 text-gray-700 font-mono text-[10px]">-</span>
                  {!isBans && (
                    <span className="text-center text-gray-700 font-mono text-[10px]">-</span>
                  )}
                </div>
              ))}
          </>
        ) : (
          <div className="p-8 text-center text-gray-500 text-xs">
            {resolvedEmptyLabel}
          </div>
        )}
      </div>

      {/* Paginación */}
      {!hidePagination && (
        <div className="flex items-center justify-between pt-3 mt-auto border-t border-gray-700/50">
          <span className="text-[10px] text-gray-500 font-mono">
            {data.length === 0 ? "0" : startIndex + 1}-{Math.min(startIndex + itemsPerPage, data.length)} / {data.length}
          </span>
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1 hover:bg-gray-800 rounded disabled:opacity-30 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5 text-gray-400" />
            </button>
            <span className="text-[10px] text-gray-400 px-1 font-mono">
              {currentPage}/{totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1 hover:bg-gray-800 rounded disabled:opacity-30 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
