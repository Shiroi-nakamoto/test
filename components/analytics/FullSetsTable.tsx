"use client";

import { useState, useEffect } from "react";
import { useTranslation } from "@/lib/i18n";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TeamGameRow } from "@/lib/analytics/teamDeepDive";
import { getTeamLogoUrl } from "@/lib/teams";

interface FullSetsTableProps {
  data: TeamGameRow[];
  isLoading?: boolean;
  itemsPerPage?: number;
  variant?: "team" | "brawler";
  isZoomed?: boolean;
}

const TEAM_GRID_STYLE = {
  display: "grid",
  gridTemplateColumns: "18px 74px 1px 74px minmax(36px, 1fr) 74px 1px 74px 36px 40px",
  columnGap: "6px",
};

const BRAWLER_GRID_STYLE = {
  display: "grid",
  gridTemplateColumns: "18px 28px 78px 28px 78px minmax(36px, 0.8fr) minmax(42px, 0.8fr)",
};

const ZOOMED_GRID_STYLE = {
  display: "grid",
  gridTemplateColumns: "24px 28px minmax(90px, 1.2fr) 80px 80px 24px 80px 80px minmax(90px, 1.2fr) 28px 65px 55px",
  columnGap: "12px",
};

function BrawlerIcon({ id, name, isBan = false }: { id: number | null; name?: string; isBan?: boolean }) {
  return (
    <div
      className={`w-6 h-6 rounded-md bg-primary/15 border border-primary/20 flex-shrink-0 overflow-hidden ${
        isBan ? "grayscale contrast-125 opacity-75 ring-1 ring-red-500/30" : ""
      }`}
      title={isBan ? `Ban: ${name || "Unknown"}` : name}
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

function TeamLogo({ name }: { name?: string }) {
  const logoUrl = getTeamLogoUrl(name);
  return (
    <div
      className="w-6 h-6 rounded-md bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden flex-shrink-0"
      title={name || "unknown"}
    >
      <img
        src={logoUrl}
        alt={name || "team"}
        className="w-5 h-5 object-contain"
        onError={(e) => {
          (e.target as HTMLImageElement).src = "/team/default.png";
        }}
      />
    </div>
  );
}

function formatTeamName(name?: string | null): string {
  if (!name) return "UKN";
  const clean = name.trim();
  if (clean.toLowerCase() === "unknown" || clean === "?") return "UKN";
  return clean;
}

export default function FullSetsTable({
  data,
  isLoading = false,
  itemsPerPage = 15,
  variant = "team",
  isZoomed = false,
}: FullSetsTableProps) {
  const { L } = useTranslation();
  const GRID_STYLE = isZoomed
    ? ZOOMED_GRID_STYLE
    : variant === "team"
    ? TEAM_GRID_STYLE
    : BRAWLER_GRID_STYLE;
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
    <div className="w-full flex flex-col h-full relative flex-1 justify-between">
      {/* Cabecera */}
      {isZoomed ? (
        <div
          style={GRID_STYLE}
          className="px-3 pb-2.5 mb-1 border-b border-gray-700/50 text-[10px] font-black text-gray-400 uppercase tracking-wider items-center"
        >
          <span>#</span>
          <span className="text-center">{L("LOGO", "ロゴ")}</span>
          <span className="text-left font-bold">{L("NAME TEAM", "チーム名")}</span>
          <span className="text-center text-gray-500">{L("BANS T1", "T1 BAN")}</span>
          <span className="text-center">{L("PICKS T1", "T1 ピック")}</span>
          <span className="text-center text-gray-600">VS</span>
          <span className="text-center">{L("PICKS T2", "T2 ピック")}</span>
          <span className="text-center text-gray-500">{L("BANS T2", "T2 BAN")}</span>
          <span className="text-right font-bold">{L("NAME TEAM", "チーム名")}</span>
          <span className="text-center">{L("LOGO", "ロゴ")}</span>
          <span className="text-center">{L("RESULT", "勝敗")}</span>
          <span className="text-right pr-2">{L("DATE", "日付")}</span>
        </div>
      ) : (
        <div
          style={GRID_STYLE}
          className="gap-1 px-1.5 pb-2 mb-1 border-b border-gray-700/40 text-[9px] font-black text-gray-500 uppercase tracking-wider items-center"
        >
          <span>#</span>
          {variant === "brawler" ? (
            <>
              <span className="text-center">{L("LOC", "自")}</span>
              <span>{L("Loc Picks", "自ピック")}</span>
              <span className="text-center">{L("OPP", "相手")}</span>
              <span>{L("Opp Picks", "相手ピック")}</span>
            </>
          ) : (
            <>
              <span>{L("Bans", "BAN")}</span>
              <span className="opacity-0">|</span>
              <span>{L("Our Picks", "自ピック")}</span>
              <span className="text-center">{L("OPP", "相手")}</span>
              <span>{L("Opp Picks", "相手ピック")}</span>
              <span className="opacity-0">|</span>
              <span>{L("Bans", "BAN")}</span>
            </>
          )}
          <span className="text-center">{L("Result", "勝敗")}</span>
          <span className="text-center text-right pr-2">{L("Date", "日付")}</span>
        </div>
      )}

      {/* Filas */}
      <div className={`divide-y divide-gray-800/30 ${isZoomed ? '' : 'flex-1 flex flex-col justify-around py-1'}`}>
        {paginated.length > 0 ? (
          <>
            {paginated.map((game, idx) => {
              if (isZoomed) {
                return (
                  <div
                    key={game.id}
                    style={GRID_STYLE}
                    className="items-center py-2 px-3 hover:bg-primary/5 transition-colors rounded-lg"
                  >
                    <span className="text-gray-500 font-mono text-[11px]">
                      {startIndex + idx + 1}
                    </span>

                    {/* LOGO TEAM 1 */}
                    <div className="flex justify-center">
                      <TeamLogo name={game.localName} />
                    </div>

                    {/* NAME TEAM 1 */}
                    <div className="min-w-0 pr-1">
                      <span className="truncate text-xs font-bold text-white uppercase block" title={formatTeamName(game.localName)}>
                        {formatTeamName(game.localName)}
                      </span>
                    </div>

                    {/* BANS T1 (Grayscale) */}
                    <div className="flex gap-0.5 justify-center">
                      {(game.ourBans && game.ourBans.length > 0
                        ? game.ourBans
                        : [{ id: null, name: "-" }, { id: null, name: "-" }, { id: null, name: "-" }]
                      ).slice(0, 3).map((p, i) => (
                        <BrawlerIcon key={i} id={p.id} name={p.name} isBan={true} />
                      ))}
                    </div>

                    {/* PICKS T1 */}
                    <div className="flex gap-0.5 justify-center">
                      {game.ourPicks.map((p, i) => (
                        <BrawlerIcon key={i} id={p.id} name={p.name} />
                      ))}
                    </div>

                    <span className="text-center text-[10px] font-black text-gray-600">VS</span>

                    {/* PICKS T2 */}
                    <div className="flex gap-0.5 justify-center">
                      {(game.oppPicks || []).map((p, i) => (
                        <BrawlerIcon key={i} id={p.id} name={p.name} />
                      ))}
                    </div>

                    {/* BANS T2 (Grayscale) */}
                    <div className="flex gap-0.5 justify-center">
                      {(game.oppBans && game.oppBans.length > 0
                        ? game.oppBans
                        : [{ id: null, name: "-" }, { id: null, name: "-" }, { id: null, name: "-" }]
                      ).slice(0, 3).map((p, i) => (
                        <BrawlerIcon key={i} id={p.id} name={p.name} isBan={true} />
                      ))}
                    </div>

                    {/* NAME TEAM 2 */}
                    <div className="min-w-0 pl-1 text-right">
                      <span className="truncate text-xs font-bold text-white uppercase block" title={formatTeamName(game.opponentName)}>
                        {formatTeamName(game.opponentName)}
                      </span>
                    </div>

                    {/* LOGO TEAM 2 */}
                    <div className="flex justify-center">
                      <TeamLogo name={game.opponentName} />
                    </div>

                    {/* RESULT */}
                    <span
                      className={`text-center text-[10px] font-black uppercase px-2 py-1 rounded ${
                        game.won
                          ? "bg-green-500/15 text-green-400"
                          : "bg-red-500/15 text-red-400"
                      }`}
                    >
                      {game.won ? "WIN" : "LOSS"}
                    </span>

                    {/* DATE */}
                    <span className="text-right pr-2 text-[11px] text-gray-400 font-medium">
                      {new Date(game.date).toLocaleDateString(undefined, { month: "2-digit", day: "2-digit" })}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={game.id}
                  style={GRID_STYLE}
                  className="items-center gap-1 py-1.5 px-1.5 hover:bg-primary/5 transition-colors rounded-lg border border-transparent hover:border-white/10"
                >
                  <span className="text-gray-500 font-mono text-[10px]">
                    {startIndex + idx + 1}
                  </span>

                  {variant === "brawler" ? (
                    <>
                      <TeamLogo name={game.localName} />
                      <div className="flex gap-0.5">
                        {game.ourPicks.map((p, i) => (
                          <BrawlerIcon key={i} id={p.id} name={p.name} />
                        ))}
                      </div>
                      <TeamLogo name={game.opponentName} />
                      <div className="flex gap-0.5">
                        {(game.oppPicks || []).map((p, i) => (
                          <BrawlerIcon key={i} id={p.id} name={p.name} />
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex gap-0.5">
                        {(game.ourBans && game.ourBans.length > 0
                          ? game.ourBans
                          : [{ id: null, name: "-" }, { id: null, name: "-" }, { id: null, name: "-" }]
                        ).slice(0, 3).map((p, i) => (
                          <BrawlerIcon key={i} id={p.id} name={p.name} isBan={true} />
                        ))}
                      </div>
                      <div className="w-[1px] h-5 bg-[var(--color-primary)] opacity-40 self-center" />
                      <div className="flex gap-0.5">
                        {game.ourPicks.map((p, i) => (
                          <BrawlerIcon key={i} id={p.id} name={p.name} />
                        ))}
                      </div>
                      <span className="truncate text-[11px] font-bold text-white text-center" title={formatTeamName(game.opponentName)}>
                        {formatTeamName(game.opponentName)}
                      </span>
                      <div className="flex gap-0.5">
                        {(game.oppPicks || []).map((p, i) => (
                          <BrawlerIcon key={i} id={p.id} name={p.name} />
                        ))}
                      </div>
                      <div className="w-[1px] h-5 bg-[var(--color-primary)] opacity-40 self-center" />
                      <div className="flex gap-0.5">
                        {(game.oppBans && game.oppBans.length > 0
                          ? game.oppBans
                          : [{ id: null, name: "-" }, { id: null, name: "-" }, { id: null, name: "-" }]
                        ).slice(0, 3).map((p, i) => (
                          <BrawlerIcon key={i} id={p.id} name={p.name} isBan={true} />
                        ))}
                      </div>
                    </>
                  )}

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
              );
            })}
            {/* Rellenar filas vacías para mantener proporciones fijas */}
            {itemsPerPage > paginated.length &&
              [...Array(itemsPerPage - paginated.length)].map((_, i) => (
                <div
                  key={`empty-${i}`}
                  style={GRID_STYLE}
                  className="items-center gap-1 py-1.5 px-1.5 opacity-0 pointer-events-none select-none"
                  aria-hidden="true"
                >
                  <span className="text-[10px] font-mono">0</span>
                  {variant === "brawler" ? (
                    <>
                      <div className="w-6 h-6 rounded-md bg-transparent" />
                      <div className="flex gap-0.5">
                        <div className="w-6 h-6 rounded-md bg-transparent" />
                      </div>
                      <div className="w-6 h-6 rounded-md bg-transparent" />
                      <div className="flex gap-0.5">
                        <div className="w-6 h-6 rounded-md bg-transparent" />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex gap-0.5">
                        <div className="w-6 h-6 rounded-md bg-transparent" />
                      </div>
                      <span className="text-[11px]">&nbsp;</span>
                      <div className="flex gap-0.5">
                        <div className="w-6 h-6 rounded-md bg-transparent" />
                      </div>
                    </>
                  )}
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
      <div className="flex items-center justify-between pt-3 mt-auto border-t border-gray-700/50">
        <span className="text-[10px] text-gray-500 font-mono">
          {data.length === 0 ? "0" : startIndex + 1}-{Math.min(startIndex + itemsPerPage, data.length)} /{" "}
          {data.length}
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
    </div>
  );
}

// update v1.1
