// components/analytics/CompactMatchupTable.tsx
'use client'

import { useState } from 'react'
import { ChevronRight, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { MatchupStats } from '@/types/brawlers'

interface CompactMatchupTableProps {
  data: MatchupStats[]
  type: 'against' | 'with'
  showAllLink?: boolean
  compact?: boolean
}

export default function CompactMatchupTable({ 
  data, 
  type, 
  showAllLink = false,
  compact = true 
}: CompactMatchupTableProps) {
  const [sortBy, setSortBy] = useState<'winRate' | 'games'>('winRate')

  const sortedData = [...data].sort((a, b) => {
    if (sortBy === 'winRate') return b.winRate - a.winRate
    return b.games - a.games
  })

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return <TrendingUp className="w-3 h-3 text-green-400" />
      case 'down': return <TrendingDown className="w-3 h-3 text-red-400" />
      default: return <Minus className="w-3 h-3 text-gray-400" />
    }
  }

  const getWinRateColor = (winRate: number) => {
    if (winRate >= 60) return 'text-green-400'
    if (winRate >= 52) return 'text-yellow-400'
    if (winRate >= 48) return 'text-gray-300'
    return 'text-red-400'
  }

  if (data.length === 0) {
    return (
      <div className="text-center py-6 text-gray-400">
        Aucune donnée disponible
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {/* En-tête */}
      <div className="flex text-xs text-gray-400 pb-2 border-b border-gray-700/30">
        <div className="w-1/2">Brawler</div>
        <div 
          className="w-1/4 text-center cursor-pointer hover:text-white"
          onClick={() => setSortBy('games')}
        >
          Matchs
        </div>
        <div 
          className="w-1/4 text-center cursor-pointer hover:text-white"
          onClick={() => setSortBy('winRate')}
        >
          WR
        </div>
      </div>

      {/* Lignes */}
      <div className="max-h-64 overflow-y-auto">
        {sortedData.map((item) => (
          <div 
            key={item.brawlerId}
            className="flex items-center py-1.5 hover:bg-gray-700/30 rounded px-1"
          >
            {/* Brawler */}
            <div className="w-1/2 flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-gray-900 overflow-hidden">
                <img
                  src={`/brawlers/${item.brawlerId}.png`}
                  alt={item.brawlerName}
                  className="w-full h-full object-contain p-0.5"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement
                    target.src = '/brawlers/default.png'
                  }}
                />
              </div>
              <div className="truncate">
                <div className="text-sm text-white truncate">{item.brawlerName}</div>
              </div>
            </div>

            {/* Matchs */}
            <div className="w-1/4 text-center text-sm text-gray-300">
              {item.games}
            </div>

            {/* WR + Trend */}
            <div className="w-1/4 flex items-center justify-center gap-1">
              <span className={`text-sm font-medium ${getWinRateColor(item.winRate)}`}>
                {item.winRate.toFixed(1)}%
              </span>
              {getTrendIcon(item.trend)}
            </div>
          </div>
        ))}
      </div>

      {/* Lien Voir tout */}
      {showAllLink && compact && (
        <div className="pt-2 border-t border-gray-700/30">
          <button className="w-full flex items-center justify-center text-xs text-blue-400 hover:text-blue-300 py-1">
            Voir tous les {data.length} brawlers <ChevronRight className="w-3 h-3 ml-1" />
          </button>
        </div>
      )}
    </div>
  )
}

// update v1.1
