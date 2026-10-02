// components/analytics/MapChart.tsx
'use client'
import { getThemeColors } from '@/lib/theme'
import { useAppContext } from '../../app/context/Appcontext'

interface MapStat {
  mapName: string
  mode: string
  games: number
  winRate: number
  pickRate: number
  trend: 'up' | 'down' | 'stable'
}

interface MapChartProps {
  type: 'against' | 'with'
  compact?: boolean
  data?: MapStat[]
}

export default function MapChart({ type, compact = false, data }: MapChartProps) {
  const { settings } = useAppContext()
  const themeColors = getThemeColors(settings.colorScheme)

  // Mock data for the example - to be replaced by real data
  const mockMapStats: MapStat[] = data || [
    { mapName: 'Gem Grab', mode: 'Gem Grab', games: 342, winRate: 58.2, pickRate: 12.3, trend: 'up' },
    { mapName: 'Brawl Ball', mode: 'Brawl Ball', games: 287, winRate: 52.7, pickRate: 8.9, trend: 'stable' },
    { mapName: 'Showdown', mode: 'Showdown', games: 412, winRate: 45.1, pickRate: 15.6, trend: 'down' },
    { mapName: 'Heist', mode: 'Heist', games: 531, winRate: 61.4, pickRate: 21.4, trend: 'up' },
    { mapName: 'Bounty', mode: 'Bounty', games: 467, winRate: 48.9, pickRate: 18.9, trend: 'up' },
    { mapName: 'Siege', mode: 'Siege', games: 389, winRate: 54.7, pickRate: 14.7, trend: 'stable' },
  ]

  const getWinRateColor = (rate: number) => {
    if (rate >= 60) return 'text-green-400'
    if (rate >= 52) return 'text-yellow-400'
    if (rate >= 48) return 'text-gray-300'
    return 'text-red-400'
  }

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up': return '↑'
      case 'down': return '↓'
      default: return '–'
    }
  }

  return (
    <div className="h-full flex flex-col">
      {compact ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="text-4xl mb-4">🗺️</div>
            <div className="text-gray-400">{type} Map Chart</div>
            <div className="text-sm text-gray-500 mt-2">
              {mockMapStats.length} maps analyzed
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto">
            <div className="space-y-2">
              {mockMapStats.map((map, index) => (
                <div
                  key={map.mapName}
                  className="flex items-center justify-between p-2 bg-gray-800/30 rounded-lg hover:bg-gray-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-300 w-8 text-center">
                      #{index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-white truncate">
                        {map.mapName}
                      </div>
                      <div className="text-xs text-gray-400">
                        {map.mode} • {map.games} matches
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className={`text-sm font-bold ${getWinRateColor(map.winRate)}`}>
                        {map.winRate.toFixed(1)}%
                      </div>
                      <div className="text-xs text-gray-400">
                        Win Rate
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-sm text-gray-300">
                        {map.pickRate.toFixed(1)}%
                      </div>
                      <div className="text-xs text-gray-400">
                        Pick Rate
                      </div>
                    </div>

                    <div className="w-8 text-center">
                      <span className={`text-sm ${map.trend === 'up' ? 'text-green-400' :
                          map.trend === 'down' ? 'text-red-400' : 'text-gray-400'
                        }`}>
                        {getTrendIcon(map.trend)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-700/30">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2 bg-gray-800/30 rounded text-center">
                <div className="font-medium text-gray-300">Avg Win Rate</div>
                <div className="text-lg text-white">
                  {(mockMapStats.reduce((sum, m) => sum + m.winRate, 0) / mockMapStats.length).toFixed(1)}%
                </div>
              </div>
              <div className="p-2 bg-gray-800/30 rounded text-center">
                <div className="font-medium text-gray-300">Total Matches</div>
                <div className="text-lg text-white">
                  {mockMapStats.reduce((sum, m) => sum + m.games, 0).toLocaleString()}
                </div>
              </div>
              <div className="p-2 bg-gray-800/30 rounded text-center">
                <div className="font-medium text-gray-300">Best Map</div>
                <div className="text-lg text-white truncate">
                  {mockMapStats.sort((a, b) => b.winRate - a.winRate)[0]?.mapName || 'N/A'}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// update v1.1
