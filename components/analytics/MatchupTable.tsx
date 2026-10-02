'use client'

import { useState, useEffect } from 'react'
import {
  TrendingUp,
  TrendingDown,
  Shield,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from 'lucide-react'
import { MatchupStats } from '@/types/brawlers'

interface MatchupTableProps {
  title?: string
  data: MatchupStats[]
  type: 'against' | 'with'
  compact?: boolean
  isLoading?: boolean
}

const ITEMS_PER_PAGE = 10

export default function MatchupTable({
  title,
  data,
  type,
  compact = true,
  isLoading = false,
}: MatchupTableProps) {
  const [sortBy, setSortBy] = useState<'winRate' | 'games' | 'name' | 'balanced'>('winRate')
  const [currentPage, setCurrentPage] = useState(1)

  const sortedData = [...data].sort((a, b) => {
    if (sortBy === 'winRate') return b.winRate - a.winRate
    if (sortBy === 'games') return b.games - a.games
    if (sortBy === 'balanced') {
      const scoreA = a.winRate * Math.pow(a.games, 0.7)
      const scoreB = b.winRate * Math.pow(b.games, 0.7)
      return scoreB - scoreA
    }
    return a.brawlerName.localeCompare(b.brawlerName)
  })

  const totalPages = Math.ceil(sortedData.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const endIndex = startIndex + ITEMS_PER_PAGE
  const paginatedData = sortedData.slice(startIndex, endIndex)

  useEffect(() => {
    setCurrentPage(1)
  }, [data.length])

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return <TrendingUp className="w-3 h-3 text-green-400" />
      case 'down': return <TrendingDown className="w-3 h-3 text-red-400" />
      default: return <div className="w-3 h-3 text-gray-400">–</div>
    }
  }

  const getWinRateColor = (rate: number) => {
    // Consistent color scale: Red (Low) -> Yellow (Mid) -> Green (High)
    if (rate >= 60) return 'text-green-400'
    if (rate >= 50) return 'text-yellow-400'
    if (rate >= 40) return 'text-orange-400'
    return 'text-red-400'
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {[...Array(10)].map((_, i) => (
          <div key={i} className="h-24 bg-gray-800/50 rounded-lg animate-pulse"></div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-1 flex flex-col h-full">
      {title && (
        <div className="mb-2">
          <h3 className="text-sm font-bold text-gray-300 uppercase tracking-wider">{title}</h3>
        </div>
      )}
      {!compact && (
        <div className="pb-2 mb-2 border-b border-gray-700/30">
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <Shield className="w-4 h-4" />
            <span>Frequent Matchups</span>
            <span
              className={`inline-block px-2 py-0.5 rounded font-medium ${type === 'against'
                ? 'text-red-400 bg-red-400/25'
                : 'text-green-400 bg-green-400/25'
                }`}
            >
              {type === 'against' ? 'against' : 'with'}
            </span>
          </div>
        </div>
      )}

      {/* En-tête / Tri */}
      <div className="flex items-center justify-end gap-2 pb-2 mb-2 border-b border-gray-700/30">
        <div className="text-xs text-gray-400">Sort by:</div>
        <button
          onClick={() => {
            setSortBy('games')
            setCurrentPage(1)
          }}
          className={`px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${sortBy === 'games'
            ? 'bg-primary/30 text-primary font-bold'
            : 'bg-gray-800/50 text-gray-400 hover:text-white'
            }`}
        >
          Games
          {sortBy === 'games' && <ArrowUpDown className="w-3 h-3" />}
        </button>
        <button
          onClick={() => {
            setSortBy('winRate')
            setCurrentPage(1)
          }}
          className={`px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${sortBy === 'winRate'
            ? 'bg-primary/30 text-primary font-bold'
            : 'bg-gray-800/50 text-gray-400 hover:text-white'
            }`}
        >
          Win Rate
          {sortBy === 'winRate' && <ArrowUpDown className="w-3 h-3" />}
        </button>
        <button
          onClick={() => {
            setSortBy('balanced')
            setCurrentPage(1)
          }}
          className={`px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${sortBy === 'balanced'
            ? 'bg-primary/30 text-primary font-bold'
            : 'bg-gray-800/50 text-gray-400 hover:text-white'
            }`}
          title="Score = Winrate × Games^0.7"
        >
          Impact
          {sortBy === 'balanced' && <ArrowUpDown className="w-3 h-3" />}
        </button>
      </div>

      {/* LISTE */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {paginatedData.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {paginatedData.map((item, index) => (
              <div
                key={item.brawlerId}
                className="p-1.5 bg-gray-800/30 rounded-xl hover:bg-gray-800/50 transition-all border border-transparent hover:border-gray-700/50"
              >
                {/* Brawler Icons */}
                <div className="flex items-center gap-1.5 mb-1">
                  <div className="flex gap-1 overflow-visible mr-1">
                    {item.brawlerIds && item.brawlerIds.length > 0 ? (
                      item.brawlerIds.map((id) => (
                        <div key={id} className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/20 flex-shrink-0 flex items-center justify-center overflow-hidden">
                          <img
                            src={`/brawlers/${id}.png`}
                            alt={`Brawler ${id}`}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              ; (e.target as HTMLImageElement).src = '/brawlers/default.png'
                            }}
                          />
                        </div>
                      ))
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/20 flex-shrink-0 flex items-center justify-center overflow-hidden">
                        <img
                          src={`/brawlers/${item.brawlerId}.png`}
                          alt={item.brawlerName}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            ; (e.target as HTMLImageElement).src = '/brawlers/default.png'
                          }}
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-white truncate font-bold">{item.brawlerName}</div>
                    <div className="text-[10px] text-gray-500 font-medium">#{startIndex + index + 1} • {item.games} matches</div>
                  </div>
                  {getTrendIcon(item.trend)}
                </div>

                {/* Stats */}
                <div className="flex items-center justify-between pt-1 border-t border-gray-700/30 mt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-gray-500 uppercase">WR</span>
                    <span className={`text-xs font-bold ${getWinRateColor(item.winRate)}`}>
                      {item.winRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-gray-300 font-medium">
                      {item.games.toLocaleString()}
                    </span>
                    <span className="text-[10px] text-gray-500 uppercase">Games</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-12 text-center text-gray-500 text-sm italic">
            No data available for this selection
          </div>
        )}
      </div>

      {/* Pagination */}
      {sortedData.length > ITEMS_PER_PAGE && (
        <div className="pt-3 border-t border-gray-700/30 flex items-center justify-between mt-auto">
          <div className="text-[10px] text-gray-500 font-mono">
            {startIndex + 1}-{Math.min(endIndex, sortedData.length)} / {sortedData.length}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="p-1.5 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-gray-400" />
            </button>
            <span className="text-xs text-gray-400 font-medium">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-colors"
            >
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// update v1.1
