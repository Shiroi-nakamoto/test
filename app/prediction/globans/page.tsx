"use client";

import { useState, useEffect } from "react";
import { Ban, Map as MapIcon, Users, Activity, Loader2, Sparkles } from "lucide-react";
import { Team, getAllTeams, REGIONS } from "@/lib/teams";
import type { Map as MapType } from "@/types/brawlers";
import { getAvailableMaps } from "@/lib/analytics/calculations";
import TeamSelector from "@/components/analytics/TeamSelector";
import MapSelector from "@/components/analytics/MapSelector";
import TimeRangeControl, { TimeRangeValue } from "@/components/analytics/TimeRangeControl";
import { calculateGlobansPrediction, GlobansPredictionResult } from "@/lib/analytics/globansPrediction";

function BrawlerImage({ id, name, className = "" }: { id: number, name: string, className?: string }) {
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

export default function GlobansPredictPage() {
    const [teams, setTeams] = useState<Team[]>([]);
    const [maps, setMaps] = useState<MapType[]>([]);
    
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
    
    // Selectors for maps (up to 5)
    const [selectedMaps, setSelectedMaps] = useState<(MapType | null)[]>([null, null, null, null, null]);

    const [isCalculating, setIsCalculating] = useState(false);
    const [results, setResults] = useState<GlobansPredictionResult[]>([]);

    useEffect(() => {
        async function init() {
            setTeams(getAllTeams());
            const availableMaps = await getAvailableMaps();
            setMaps(availableMaps);
        }
        init();
    }, []);

    const handleCalculate = async () => {
        if (!localTeam || !opponentTeam) return;
        setIsCalculating(true);
        
        const mapNames = selectedMaps.filter(m => m !== null).map(m => m!.name);
        try {
            const timeParams = {
                days: timeRange.mode === 'days' ? parseInt(timeRange.days) : undefined,
                startDate: timeRange.startDate || undefined,
                endDate: timeRange.endDate || undefined
            };
            
            const res = await calculateGlobansPrediction(localTeam, opponentTeam, region, mapNames, timeParams);
            setResults(res);
        } catch (err) {
            console.error("Failed to calculate predictions", err);
        } finally {
            setIsCalculating(false);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gray-900/40 p-6 rounded-2xl border border-gray-800/50 backdrop-blur-sm">
                <div>
                    <h1 className="text-3xl font-lilita tracking-wide text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-orange-500 flex items-center gap-3">
                        <Ban className="w-8 h-8 text-red-500" />
                        Global Bans Predict
                    </h1>
                    <p className="text-gray-400 mt-2">
                        Predict the 2 global bans your opponent will make based on region meta, your team's top picks, and their history.
                    </p>
                </div>
                
                <button 
                    onClick={handleCalculate}
                    disabled={!localTeam || !opponentTeam || isCalculating}
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-bold text-white transition-all shadow-[0_0_20px_rgba(239,68,68,0.3)] hover:shadow-[0_0_30px_rgba(239,68,68,0.5)]"
                >
                    {isCalculating ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                        <Sparkles className="w-5 h-5" />
                    )}
                    {isCalculating ? "Analyzing..." : "Analyze Bans"}
                </button>
            </div>

            {/* Selectors Area */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Local Team */}
                <div className="bg-gray-900/60 p-4 rounded-2xl border border-gray-800/50">
                    <h2 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary" />
                        Your Team (Local)
                    </h2>
                    <TeamSelector 
                        teams={teams}
                        selectedTeam={localTeam}
                        onSelectTeam={setLocalTeam}
                    />
                </div>

                {/* Region & TimeRange */}
                <div className="bg-gray-900/60 p-4 rounded-2xl border border-gray-800/50 flex flex-col justify-between gap-4">
                    <div>
                        <h2 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2">
                            <Activity className="w-4 h-4 text-green-400" />
                            Region Data
                        </h2>
                        <div className="relative">
                            <select
                                value={region}
                                onChange={(e) => setRegion(e.target.value)}
                                className="w-full appearance-none bg-gray-800/60 border border-gray-700/50 rounded-xl px-4 py-3 text-white font-semibold focus:outline-none focus:border-green-400/50 transition-colors text-sm"
                            >
                                {REGIONS.map(r => (
                                    <option key={r} value={r}>{r === 'ALL' ? 'Global (All Regions)' : r}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    
                    <div>
                        <h2 className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                            Time Range
                        </h2>
                        <TimeRangeControl value={timeRange} onChange={setTimeRange} />
                    </div>
                </div>

                {/* Opponent Team */}
                <div className="bg-gray-900/60 p-4 rounded-2xl border border-gray-800/50">
                    <h2 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2">
                        <Users className="w-4 h-4 text-red-400" />
                        Opponent Team
                    </h2>
                    <TeamSelector 
                        teams={teams}
                        selectedTeam={opponentTeam}
                        onSelectTeam={setOpponentTeam}
                    />
                </div>
            </div>

            {/* Maps Row */}
            <div className="bg-gray-900/60 p-4 rounded-2xl border border-gray-800/50">
                 <h2 className="text-sm font-bold text-gray-400 mb-3 flex items-center gap-2">
                    <MapIcon className="w-4 h-4" />
                    Draft Maps (Select 1-5, leave as 'All Maps' if unknown)
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {[0, 1, 2, 3, 4].map(index => (
                        <MapSelector
                            key={index}
                            maps={maps}
                            selectedMap={selectedMaps[index]}
                            onSelectMap={(map) => {
                                const newMaps = [...selectedMaps];
                                newMaps[index] = map;
                                setSelectedMaps(newMaps);
                            }}
                            variant="compact"
                        />
                    ))}
                </div>
            </div>

            {/* Results */}
            {results.length > 0 && (
                <div className="space-y-4">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <Ban className="w-5 h-5 text-red-500" />
                        Predicted Global Bans
                    </h2>
                    
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {results.slice(0, 2).map((res, idx) => (
                            <div key={res.brawlerId} className="relative overflow-hidden bg-gradient-to-br from-gray-900 to-gray-950 rounded-2xl border border-red-500/20 p-6 shadow-[0_0_15px_rgba(239,68,68,0.1)] group hover:border-red-500/40 transition-all">
                                {/* Background glow */}
                                <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/10 blur-3xl rounded-full -mr-16 -mt-16 pointer-events-none"></div>
                                
                                <div className="flex gap-6 relative z-10">
                                    <div className="w-24 h-24 flex-shrink-0">
                                        <BrawlerImage id={res.brawlerId} name={res.brawlerName} className="w-full h-full drop-shadow-2xl" />
                                    </div>
                                    <div className="flex-1 flex flex-col justify-center">
                                        <div className="text-xs font-black text-red-500 tracking-widest uppercase mb-1">
                                            Predicted Ban #{idx + 1}
                                        </div>
                                        <h3 className="text-3xl font-lilita text-white tracking-wide">{res.brawlerName}</h3>
                                        <p className="text-gray-400 text-sm mt-1">{res.reason}</p>
                                    </div>
                                </div>

                                <div className="mt-6 grid grid-cols-3 gap-4">
                                    <div className="bg-black/30 rounded-xl p-3 border border-white/5">
                                        <div className="text-xs text-gray-500 font-semibold mb-1 uppercase">Local Pick Rate</div>
                                        <div className="text-lg font-bold text-primary">{res.localPickRate.toFixed(1)}%</div>
                                    </div>
                                    <div className="bg-black/30 rounded-xl p-3 border border-white/5">
                                        <div className="text-xs text-gray-500 font-semibold mb-1 uppercase">Faced by Opponent</div>
                                        <div className="text-lg font-bold text-orange-400">{res.opponentAgainstPickRate.toFixed(1)}%</div>
                                    </div>
                                    <div className="bg-black/30 rounded-xl p-3 border border-white/5">
                                        <div className="text-xs text-gray-500 font-semibold mb-1 uppercase">Region Meta Pick</div>
                                        <div className="text-lg font-bold text-green-400">{res.regionPickRate.toFixed(1)}%</div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-8 bg-gray-900/40 rounded-2xl border border-gray-800/50 overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-800/50">
                            <h3 className="font-bold text-gray-300">Other Possible Bans</h3>
                        </div>
                        <div className="divide-y divide-gray-800/50">
                            {results.slice(2, 10).map((res, idx) => (
                                <div key={res.brawlerId} className="p-4 flex items-center justify-between hover:bg-white/5 transition-colors">
                                    <div className="flex items-center gap-4">
                                        <div className="w-8 h-8 rounded bg-gray-800 flex items-center justify-center font-bold text-gray-500 text-sm">
                                            {idx + 3}
                                        </div>
                                        <div className="w-10 h-10">
                                            <BrawlerImage id={res.brawlerId} name={res.brawlerName} className="w-full h-full" />
                                        </div>
                                        <div>
                                            <div className="font-bold text-white">{res.brawlerName}</div>
                                            <div className="text-xs text-gray-500">{res.reason}</div>
                                        </div>
                                    </div>
                                    <div className="text-right text-sm">
                                        <div className="text-green-400 font-semibold">{res.regionPickRate.toFixed(1)}% Meta</div>
                                        <div className="text-primary font-semibold">{res.localPickRate.toFixed(1)}% Local</div>
                                        <div className="text-orange-400 font-semibold">{res.opponentAgainstPickRate.toFixed(1)}% Faced</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
            
            {/* Empty State / Intro */}
            {!results.length && !isCalculating && (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                    <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center mb-6">
                        <Ban className="w-10 h-10 text-red-500" />
                    </div>
                    <h3 className="text-xl font-bold text-white mb-2">Ready to Predict</h3>
                    <p className="text-gray-400 max-w-md">
                        Select your team, the opponent team, and optionally the draft maps to analyze and predict what they will ban against you.
                    </p>
                </div>
            )}
        </div>
    );
}

// update v1.1
