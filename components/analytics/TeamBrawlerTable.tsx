'use client'

import { useEffect, useState } from 'react'
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Users,
} from 'lucide-react'
import type { TeamBrawlerStats } from '@/types/brawlers'
import { getTeamLogoUrl } from '@/lib/teams'

interface TeamBrawlerTableProps {
  data?: TeamBrawlerStats[]
  compact?: boolean
  isLoading?: boolean
}

const ITEMS_PER_PAGE = 10

const getSafeWinRate = (item: TeamBrawlerStats) => {
  if (Number.isFinite(item.winRate)) return item.winRate
  return item.games > 0 ? (item.wins / item.games) * 100 : 0
}

export default function TeamBrawlerTable({
  data = [],
  compact = true,
  isLoading = false,
}: TeamBrawlerTableProps) {
  const [sortBy, setSortBy] = useState<'games' | 'winRate'>('games')
  const [currentPage, setCurrentPage] = useState(1)

  const sortedData = [...data].sort((a, b) => {
    const aWinRate = getSafeWinRate(a)
    const bWinRate = getSafeWinRate(b)
    if (sortBy === 'winRate') return bWinRate - aWinRate || b.games - a.games
    return b.games - a.games || bWinRate - aWinRate
  })

  const totalPages = Math.ceil(sortedData.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const endIndex = startIndex + ITEMS_PER_PAGE
  const paginatedData = sortedData.slice(startIndex, endIndex)

  useEffect(() => {
    setCurrentPage(1)
  }, [data.length])

  const getWinRateColor = (rate: number) => {
    if (rate >= 60) return 'text-green-400'
    if (rate >= 50) return 'text-yellow-400'
    if (rate >= 40) return 'text-orange-400'
    return 'text-red-400'
  }

  const getInitials = (name: string) => {
    const parts = name
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .split(' ')
      .filter(Boolean)

    if (parts.length === 0) return '?'
    return parts.slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {[...Array(10)].map((_, i) => (
          <div key={i} className="h-24 bg-gray-800/50 rounded-lg animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-1 flex flex-col h-full">
      {!compact && (
        <div className="pb-2 mb-2 border-b border-gray-700/30">
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <Users className="w-4 h-4" />
            <span>Top Teams</span>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pb-2 mb-2 border-b border-gray-700/30">
        <div className="text-xs text-gray-400">Sort by:</div>
        <button
          onClick={() => {
            setSortBy('games')
            setCurrentPage(1)
          }}
          className={`px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${
            sortBy === 'games'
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
          className={`px-2 py-1 text-xs rounded flex items-center gap-1 transition-all ${
            sortBy === 'winRate'
              ? 'bg-primary/30 text-primary font-bold'
              : 'bg-gray-800/50 text-gray-400 hover:text-white'
          }`}
        >
          Win Rate
          {sortBy === 'winRate' && <ArrowUpDown className="w-3 h-3" />}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {paginatedData.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {paginatedData.map((item, index) => (
              <div
                key={item.teamName}
                className="p-1.5 bg-gray-800/30 rounded-xl hover:bg-gray-800/50 transition-all border border-transparent hover:border-gray-700/50"
              >
                {(() => {
                  const winRate = getSafeWinRate(item)
                  return (
                    <>
                      <div className="flex items-center gap-1.5 mb-1">
                        <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/20 flex-shrink-0 flex items-center justify-center overflow-hidden">
                          <img
                            src={getTeamLogoUrl(item.teamName)}
                            alt={item.teamName}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              const target = e.currentTarget
                              target.style.display = 'none'
                              if (target.nextElementSibling) {
                                ;(target.nextElementSibling as HTMLElement).style.display = 'flex'
                              }
                            }}
                          />
                          <div className="hidden w-full h-full items-center justify-center text-xs font-bold text-primary">
                            {getInitials(item.teamName)}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-white truncate font-bold">{item.teamName}</div>
                          <div className="text-[10px] text-gray-500 font-medium">
                            #{startIndex + index + 1} - {item.games} matches
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-gray-700/30 mt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-gray-500 uppercase">WR</span>
                          <span className={`text-xs font-bold ${getWinRateColor(winRate)}`}>
                            {winRate.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-gray-300 font-medium">
                            {item.wins.toLocaleString()}-{(item.games - item.wins).toLocaleString()}
                          </span>
                          <span className="text-[10px] text-gray-500 uppercase">Record</span>
                        </div>
                      </div>
                    </>
                  )
                })()}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-12 text-center text-gray-500 text-sm italic">
            No team data available for this selection
          </div>
        )}
      </div>

      {sortedData.length > ITEMS_PER_PAGE && (
        <div className="pt-3 border-t border-gray-700/30 flex items-center justify-between mt-auto">
          <div className="text-[10px] text-gray-500 font-mono">
            {startIndex + 1}-{Math.min(endIndex, sortedData.length)} / {sortedData.length}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="p-1.5 hover:bg-gray-800 rounded-lg disabled:opacity-20 transition-colors"
            >
              <ChevronLeft className="w-4 h-4 text-gray-400" />
            </button>
            <span className="text-xs text-gray-400 font-medium">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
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
