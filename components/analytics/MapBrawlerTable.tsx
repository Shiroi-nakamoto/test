'use client'

import { useState, useEffect } from 'react'
import {
    TrendingUp,
    ChevronLeft,
    ChevronRight,
    ArrowUpDown,
    Trophy,
    Target,
    Ban,
    Activity,
    Maximize2,
    Minimize2,
    Lock
} from 'lucide-react'
import { MapBrawlerStats } from '@/types/brawlers'

interface MapBrawlerTableProps {
    data: MapBrawlerStats[]
    isLoading?: boolean
    isPro?: boolean
    isMaximized?: boolean
    onToggleMaximize?: () => void
}

const ITEMS_PER_PAGE_DEFAULT = 6
const ITEMS_PER_PAGE_MAXIMIZED = 48

export default function MapBrawlerTable({
    data,
    isLoading = false,
    isPro = false,
    isMaximized = false,
    onToggleMaximize
}: MapBrawlerTableProps) {
    const [sortBy, setSortBy] = useState<'winRate' | 'pickRate' | 'banRate' | 'impactScore' | 'name'>('impactScore')
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = isMaximized ? ITEMS_PER_PAGE_MAXIMIZED : ITEMS_PER_PAGE_DEFAULT

    const sortedData = [...data].sort((a, b) => {
        if (sortBy === 'winRate') return b.winRate - a.winRate
        if (sortBy === 'pickRate') return b.pickRate - a.pickRate
        if (sortBy === 'banRate') return b.banRate - a.banRate
        if (sortBy === 'impactScore') return b.impactScore - a.impactScore
        return a.brawlerName.localeCompare(b.brawlerName)
    })

    const totalPages = Math.ceil(sortedData.length / itemsPerPage)
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    const paginatedData = sortedData.slice(startIndex, endIndex)

    useEffect(() => {
        setCurrentPage(1)
    }, [data.length])

    const getWinRateColor = (rate: number) => {
        if (rate >= 60) return 'text-green-400'
        if (rate >= 52) return 'text-yellow-400'
        if (rate >= 48) return 'text-gray-300'
        return 'text-red-400'
    }

    if (isLoading) {
        return (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[...Array(9)].map((_, i) => (
                    <div key={i} className="h-32 bg-gray-800/50 rounded-xl animate-pulse"></div>
                ))}
            </div>
        )
    }

    return (
        <div className="space-y-4 flex flex-col h-full overflow-hidden">
            {/* Filters / Sort */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-primary/20 flex-shrink-0">
                <div className="flex items-center gap-3">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <Activity className="w-5 h-5 text-primary" />
                        Brawlers Performance
                    </h3>
                    {onToggleMaximize && (
                        <button
                            onClick={onToggleMaximize}
                            className="p-1.5 bg-gray-800/50 hover:bg-gray-700/50 rounded-lg border border-primary/20 text-gray-400 hover:text-white transition-all group"
                            title={isMaximized ? "Minimize" : "Maximize"}
                        >
                            {isMaximized ? (
                                <Minimize2 className="w-4 h-4 group-hover:scale-110 transition-transform" />
                            ) : (
                                <Maximize2 className="w-4 h-4 group-hover:scale-110 transition-transform" />
                            )}
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 uppercase font-semibold">Sort by:</span>
                    <div className="flex bg-gray-900/50 p-1 rounded-lg border border-primary/20">
                        {[
                            { id: 'impactScore', label: 'Impact', icon: Activity },
                            { id: 'winRate', label: 'Win', icon: Trophy },
                            { id: 'pickRate', label: 'Pick', icon: Target },
                            { id: 'banRate', label: 'Ban', icon: Ban },
                        ].map((option) => (
                            <button
                                key={option.id}
                                onClick={() => setSortBy(option.id as any)}
                                className={`px-3 py-1.5 text-xs rounded-md flex items-center gap-1.5 transition-all ${sortBy === option.id
                                    ? 'bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20'
                                    : 'text-gray-400 hover:text-gray-200'
                                    }`}
                            >
                                <option.icon className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{option.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                {paginatedData.length > 0 ? (
                    <div className={`grid gap-4 pr-2 ${isMaximized
                        ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
                        : 'grid-cols-2 md:grid-cols-3'
                        }`}>
                        {paginatedData.map((item, index) => (
                            <div
                                key={item.brawlerId}
                                className="group relative p-3 bg-gray-800/30 rounded-2xl hover:bg-gray-800/50 transition-all border border-transparent hover:border-gray-700/50 overflow-hidden shadow-sm"
                            >
                                {/* Background Rank Number */}
                                <div className="absolute -right-1 -top-2 text-5xl font-black text-white/5 italic pointer-events-none group-hover:text-primary/10 transition-colors">
                                    {startIndex + index + 1}
                                </div>

                                <div className="flex items-center gap-3 mb-2 relative z-10">
                                    <div className="w-10 h-10 rounded-lg bg-primary/15 border border-primary/20 flex-shrink-0 flex items-center justify-center overflow-hidden group-hover:scale-110 transition-transform">
                                        <img
                                            src={`/brawlers/${item.brawlerId}.png`}
                                            alt={item.brawlerName}
                                            className="w-full h-full object-cover"
                                            onError={(e) => {
                                                ; (e.target as HTMLImageElement).src = '/brawlers/default.png'
                                            }}
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-base font-bold text-white truncate leading-tight">{item.brawlerName}</div>
                                        <div className="text-[10px] text-gray-400 font-mono uppercase tracking-wider">Score: {item.impactScore.toFixed(1)}</div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2 relative z-10">
                                    <div className="flex flex-col">
                                        <span className="text-[9px] text-gray-500 uppercase font-bold tracking-tighter">Win</span>
                                        <span className={`text-sm font-black ${getWinRateColor(item.winRate)}`}>{item.winRate.toFixed(1)}%</span>
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[9px] text-gray-500 uppercase font-bold tracking-tighter">Pick</span>
                                        <span className="text-sm font-black text-blue-400">{item.pickRate.toFixed(1)}%</span>
                                    </div>
                                    <div className="flex flex-col">
                                        <span className="text-[9px] text-gray-500 uppercase font-bold tracking-tighter">Ban</span>
                                        <span className="text-sm font-black text-red-500">{item.banRate.toFixed(1)}%</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center text-gray-500 space-y-4">
                        <div className="p-4 bg-gray-800/20 rounded-full">
                            <Target className="w-12 h-12 opacity-20" />
                        </div>
                        <p className="italic text-sm">No data for this map</p>
                    </div>
                )}
            </div>

            {/* Pagination */}
            {
                sortedData.length > itemsPerPage && (
                    <div className="pt-4 border-t border-primary/20 flex items-center justify-between flex-shrink-0">
                        <div className="text-xs text-gray-500 font-medium hidden sm:block">
                            Showing <span className="text-gray-300 font-bold">{startIndex + 1}-{Math.min(endIndex, sortedData.length)}</span> of <span className="text-gray-300 font-bold">{sortedData.length}</span> brawlers
                        </div>
                        <div className="flex items-center gap-4 bg-gray-900/50 p-1 rounded-xl border border-primary/20 mx-auto sm:mx-0">
                            <button
                                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                disabled={currentPage === 1}
                                className="p-2 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-all hover:text-primary"
                            >
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            <div className="flex items-center gap-1">
                                <span className="text-sm font-bold text-white">{currentPage}</span>
                                <span className="text-xs text-gray-600">/</span>
                                <span className="text-sm font-bold text-gray-400">{totalPages}</span>
                            </div>
                            <button
                                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                disabled={currentPage === totalPages}
                                className="p-2 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-all hover:text-primary"
                            >
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                )
            }
        </div >
    )
}

// update v1.1
