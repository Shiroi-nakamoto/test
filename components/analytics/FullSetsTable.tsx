"use client";

import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TeamGameRow } from "@/lib/analytics/teamDeepDive";

interface FullSetsTableProps {
  data: TeamGameRow[];
  isLoading?: boolean;
  itemsPerPage?: number;
  variant?: "team" | "brawler";
}

const TEAM_GRID_STYLE = {
  display: "grid",
  gridTemplateColumns: "18px 78px minmax(36px, 1fr) 78px minmax(36px, 0.8fr) minmax(46px, 0.8fr)",
};

const BRAWLER_GRID_STYLE = {
  display: "grid",
  gridTemplateColumns: "18px minmax(36px, 1fr) 78px minmax(36px, 1fr) 78px minmax(36px, 0.8fr) minmax(46px, 0.8fr)",
};

function BrawlerIcon({ id, name }: { id: number | null; name?: string }) {
  return (
    <div
      className="w-6 h-6 rounded-md bg-primary/15 border border-primary/20 flex-shrink-0 overflow-hidden"
      title={name}
    >
      <img
        src={`/brawlers/${id}.png`}
        alt={name || "brawler"}
        className="w-full h-full object-cover"
        onError={(e) => {
          (e.target as HTMLImageElement).src = "/brawlers/default.png";
        }}
      />
    </div>
  );
}

export default function FullSetsTable({
  data,
  isLoading = false,
  itemsPerPage = 15,
  variant = "team",
}: FullSetsTableProps) {
  const GRID_STYLE = variant === "team" ? TEAM_GRID_STYLE : BRAWLER_GRID_STYLE;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [data.length]);

  const totalPages = Math.max(1, Math.ceil(data.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginated = data.slice(startIndex, startIndex + itemsPerPage);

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
    <div className="flex flex-col">
      {/* Cabecera */}
      <div
        style={GRID_STYLE}
        className="gap-1 px-1.5 pb-2 mb-1 border-b border-gray-700/40 text-[9px] font-black text-gray-500 uppercase tracking-wider"
      >
        <span>#</span>
        {variant === "brawler" && <span className="text-center">LOC</span>}
        <span>{variant === "brawler" ? "Loc Picks" : "Our Picks"}</span>
        <span className="text-center">OPP</span>
        <span>Opp Picks</span>
        <span className="text-center">Result</span>
        <span className="text-center text-right pr-2">Date</span>
      </div>

      {/* Filas */}
      <div className="divide-y divide-gray-800/30">
        {paginated.length > 0 ? (
          <>
            {paginated.map((game, idx) => (
              <div
                key={game.id}
                style={GRID_STYLE}
                className="items-center gap-1 py-1 px-1.5 hover:bg-primary/5 transition-colors rounded-lg"
              >
                <span className="text-gray-500 font-mono text-[10px]">
                  {startIndex + idx + 1}
                </span>

                {variant === "brawler" && (
                  <span className="truncate text-[11px] font-bold text-white text-center" title={game.localName}>
                    {game.localName || "Unknown"}
                  </span>
                )}

                <div className="flex gap-0.5">
                  {game.ourPicks.map((p, i) => (
                    <BrawlerIcon key={i} id={p.id} name={p.name} />
                  ))}
                </div>

                <span className="truncate text-[11px] font-bold text-white text-center" title={game.opponentName}>
                  {game.opponentName}
                </span>

                <div className="flex gap-0.5">
                  {(game.oppPicks || []).map((p, i) => (
                    <BrawlerIcon key={i} id={p.id} name={p.name} />
                  ))}
                </div>

                <span
                  className={`text-center text-[9px] font-black uppercase px-1 py-0.5 rounded ${
                    game.won
                      ? "bg-green-500/15 text-green-400"
                      : "bg-red-500/15 text-red-400"
                  }`}
                >
                  {game.won ? "WIN" : "LOSS"}
                </span>

                <span className="text-right pr-2 text-[10px] text-gray-500">
                  {new Date(game.date).toLocaleDateString(undefined, { month: "2-digit", day: "2-digit" })}
                </span>
              </div>
            ))}
            {/* Rellenar filas vacías para mantener proporciones fijas */}
            {itemsPerPage > paginated.length &&
              [...Array(itemsPerPage - paginated.length)].map((_, i) => (
                <div
                  key={`empty-${i}`}
                  style={GRID_STYLE}
                  className="items-center gap-1 py-1 px-1.5 opacity-0 pointer-events-none select-none"
                  aria-hidden="true"
                >
                  <span className="text-[10px] font-mono">0</span>
                  {variant === "brawler" && <span className="text-[11px]">&nbsp;</span>}
                  <div className="flex gap-0.5">
                    <div className="w-6 h-6 rounded-md bg-transparent" />
                  </div>
                  <span className="text-[11px]">&nbsp;</span>
                  <div className="flex gap-0.5">
                    <div className="w-6 h-6 rounded-md bg-transparent" />
                  </div>
                  <span className="text-[9px]">&nbsp;</span>
                  <span className="text-[10px]">&nbsp;</span>
                </div>
              ))}
          </>
        ) : (
          <div className="py-10 text-center text-gray-500 text-xs italic">
            No games available for this selection
          </div>
        )}
      </div>

      {/* Paginación (15 en 15) */}
      <div className="pt-3 mt-2 border-t border-gray-700/30 flex items-center justify-between">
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
    </div>
  );
}

// update v1.1
