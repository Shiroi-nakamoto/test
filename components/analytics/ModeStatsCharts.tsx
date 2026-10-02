'use client'

import { useState, useEffect } from 'react'
import { Target, Users, Trophy, BarChart3, ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react'
import { ModeStats, MapStats } from '@/types/brawlers'
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend
} from 'recharts'

// Competitive modes to display in the radar
const COMPETITIVE_MODES = ['brawlball', 'hotzone', 'knockout', 'heist', 'bounty', 'gemgrab']

// More readable labels for display
const MODE_LABELS: Record<string, string> = {
  brawlball: 'Brawl Ball',
  hotzone: 'Hot Zone',
  knockout: 'Knockout',
  heist: 'Heist',
  bounty: 'Bounty',
  gemgrab: 'Gem Grab'
}

const MODE_ABBR: Record<string, string> = {
  brawlball: 'BB',
  hotzone: 'HZ',
  knockout: 'KO',
  heist: 'HT',
  bounty: 'BT',
  gemgrab: 'GG'
}

interface ModeStatsChartProps {
  data: ModeStats[] | MapStats[]
  mapStats?: MapStats[]
  type?: 'mode' | 'map'
  brawlerName?: string
  compact?: boolean
}

import { useAppContext } from '../../app/context/Appcontext'

import { getThemeColors } from '@/lib/theme'

export default function ModeStatsChart({
  data,
  mapStats,
  type = 'mode',
  brawlerName = '',
  compact = false
}: ModeStatsChartProps) {
  const { settings } = useAppContext()
  const themeColors = getThemeColors(settings.colorScheme)

  // Utiliser mapStats si type === 'map', sinon data
  const displayData = type === 'map' && mapStats ? mapStats : data
  // Helpers
  const getModeIcon = (mode: string) => {
    const modeLower = mode.toLowerCase()
    if (modeLower.includes('gem')) return '💎'
    if (modeLower.includes('ball')) return '⚽'
    if (modeLower.includes('bounty')) return '🎯'
    if (modeLower.includes('heist')) return '💰'
    if (modeLower.includes('hot')) return '🔥'
    if (modeLower.includes('knockout')) return '🥊'
    if (modeLower.includes('showdown')) return '👑'
    return '🎮'
  }

  const getModeColor = (mode: string) => {
    const modeLower = mode.toLowerCase()
    if (modeLower.includes('gem')) return 'from-purple-500/20 to-purple-600/20'
    if (modeLower.includes('ball')) return 'from-green-500/20 to-green-600/20'
    if (modeLower.includes('bounty')) return 'from-yellow-500/20 to-yellow-600/20'
    if (modeLower.includes('heist')) return 'from-blue-500/20 to-blue-600/20'
    if (modeLower.includes('hot')) return 'from-red-500/20 to-red-600/20'
    if (modeLower.includes('knockout')) return 'from-orange-500/20 to-orange-600/20'
    if (modeLower.includes('showdown')) return 'from-gray-500/20 to-gray-600/20'
    return 'from-gray-500/20 to-gray-600/20'
  }

  // Helper pour obtenir le nom (mode ou mapName)
  const getName = (item: ModeStats | MapStats) => {
    return type === 'map' && 'mapName' in item ? item.mapName : item.mode
  }

  // États pour pagination et tri
  const [currentPage, setCurrentPage] = useState(1)
  const [sortBy, setSortBy] = useState<'winRate' | 'pickRate'>('winRate') // Internal property name kept
  // Initialize viewMode based on type: 'radar' for mode, 'chart' for map
  const [viewMode, setViewMode] = useState<'grid' | 'radar' | 'chart'>(
    type === 'mode' ? 'radar' : 'chart'
  )
  const ITEMS_PER_PAGE = 10

  const sortedData = [...(displayData || [])].sort((a, b) => {
    if (sortBy === 'winRate') return b.winRate - a.winRate
    return b.pickRate - a.pickRate
  })

  const totalPages = Math.ceil(sortedData.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const endIndex = startIndex + ITEMS_PER_PAGE
  const paginatedData = sortedData.slice(startIndex, endIndex)

  // Reset page when sort changes
  useEffect(() => {
    setCurrentPage(1)
  }, [sortBy])

  // Update viewMode when type changes
  useEffect(() => {
    setViewMode(type === 'mode' ? 'radar' : 'chart')
  }, [type])

  // Prepare competitive modes data (Win Rate + Pick Rate)
  const competitiveData = type === 'mode'
    ? COMPETITIVE_MODES.map(modeKey => {
      const modeData = (displayData as ModeStats[]).find(
        d => d.mode.toLowerCase().replace(/[-_\s]/g, '') === modeKey.replace(/[-_\s]/g, '')
      )
      return {
        mode: MODE_LABELS[modeKey] || modeKey,
        abbr: MODE_ABBR[modeKey] || modeKey,
        winRate: modeData?.winRate || 0,
        pickRate: modeData?.pickRate || 0,
        games: modeData?.games || 0,
        fullMark: 100
      }
    })
    : []

  // Prepare Map Chart Data (Top 10)
  const mapChartData = type === 'map'
    ? sortedData.slice(0, 10).map(item => {
      const mapItem = item as MapStats
      const wins = mapItem.wins || 0
      const losses = mapItem.losses || 0
      const draws = mapItem.draws || 0

      return {
        name: getName(item),
        wins,
        losses,
        draws,
        games: item.games,
        winRate: item.winRate,
        mode: mapItem.mode || 'Unknown'
      }
    })
    : []

  // Compact mode rendering - 2 colonnes de 5
  if (compact) {
    if (!displayData || displayData.length === 0) {
      return (
        <div className="rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 p-4">
          <div className="text-center py-6">
            <Target className="w-8 h-8 text-gray-500 mx-auto mb-2" />
            <div className="font-semibold text-white">No {type === 'map' ? 'Map' : 'Mode'} Data</div>
            <div className="text-xs text-gray-400">No {type === 'map' ? 'map' : 'mode'} statistics available</div>
          </div>
        </div>
      )
    }

    return (
      <div className="flex flex-col h-full">
        {/* En-tête avec toggle vue */}
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-gray-700/30">
          {/* Toggle Radar / Grid - only show for mode type */}
          {type === 'mode' && (
            <div className="flex bg-gray-800/50 rounded-lg p-1">
              <button
                onClick={() => setViewMode('radar')}
                className={`px-2 py-1 text-xs rounded flex items-center gap-1 ${viewMode === 'radar'
                  ? 'bg-primary/20 text-primary'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white'
                  }`}
              >
                📊 Radar
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2 py-1 text-xs rounded flex items-center gap-1 ${viewMode === 'radar'
                  ? 'bg-primary/20 text-primary'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white'
                  }`}
              >
                📋 Grid
              </button>
            </div>
          )}

          {/* Toggle Chart / Grid - only show for map type */}
          {type === 'map' && (
            <div className="flex bg-gray-800/50 rounded-lg p-1">
              <button
                onClick={() => setViewMode('chart')}
                className={`px-2 py-1 text-xs rounded flex items-center gap-1 ${viewMode === 'chart'
                  ? 'bg-primary/20 text-primary'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white'
                  }`}
              >
                📊 Graph
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2 py-1 text-xs rounded flex items-center gap-1 ${viewMode === 'grid'
                  ? 'bg-primary/20 text-primary'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white'
                  }`}
              >
                📋 Grid
              </button>
            </div>
          )}

          {/* Tri options - only show for grid view or map type */}
          {(viewMode === 'grid' || type === 'map') && (
            <div className="flex items-center gap-2">
              <div className="text-xs text-gray-400">Sort by:</div>
              <button
                onClick={() => {
                  setSortBy('winRate')
                  setCurrentPage(1)
                }}
                className={`px-2 py-1 text-xs rounded flex items-center gap-1 ${sortBy === 'winRate'
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white'
                  }`}
              >
                Win Rate
                {sortBy === 'winRate' && <ArrowUpDown className="w-3 h-3" />}
              </button>
              <button
                onClick={() => {
                  setSortBy('pickRate')
                  setCurrentPage(1)
                }}
                className={`px-2 py-1 text-xs rounded flex items-center gap-1 ${sortBy === 'pickRate'
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white'
                  }`}
              >
                Play Rate
                {sortBy === 'pickRate' && <ArrowUpDown className="w-3 h-3" />}
              </button>
            </div>
          )}
        </div>

        {/* Radar & Pick Rate View - for mode type only */}
        {type === 'mode' && viewMode === 'radar' && (
          <div className="flex-1 min-h-0 flex flex-row gap-4 overflow-hidden">
            {/* Left: Win Rate Radar */}
            <div className="flex-1 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={competitiveData} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                  <PolarGrid stroke="#374151" strokeOpacity={0.5} />
                  <PolarAngleAxis
                    dataKey="mode"
                    tick={{ fill: '#9ca3af', fontSize: 10 }}
                    tickLine={false}
                  />
                  <PolarRadiusAxis
                    domain={[0, 100]}
                    tick={{ fill: '#6b7280', fontSize: 9 }}
                    tickCount={5}
                    axisLine={false}
                  />
                  <Radar
                    name="Win Rate %"
                    dataKey="winRate"
                    stroke={themeColors.primary}
                    fill={themeColors.primary}
                    fillOpacity={0.5}
                    strokeWidth={2}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      border: '1px solid #374151',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '11px'
                    }}
                    formatter={(value) => [`${Number(value).toFixed(1)}%`, 'Win Rate %']}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            {/* Right: Pick Rate Bars - CORRIGÉ ICI */}
            <div className="flex-1 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={competitiveData}
                  margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
                  barCategoryGap="25%"
                  barSize={18}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.3} />
                  <XAxis
                    dataKey="abbr"
                    tick={{ fill: '#9ca3af', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    height={20}
                    padding={{ left: 10, right: 10 }}
                  />
                  <YAxis
                    domain={[0, 'auto']}
                    tick={{ fill: '#9ca3af', fontSize: 9 }}
                    axisLine={false}
                    tickLine={false}
                    width={35}
                    tickFormatter={(value) => `${value}`}
                  />
                  <Tooltip
                    cursor={{ fill: '#374151', opacity: 0.2 }}
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      border: '1px solid #374151',
                      borderRadius: '8px',
                      color: '#fff',
                      fontSize: '11px'
                    }}
                    formatter={(value) => [`${Number(value)}`, 'Play Rate']}
                  />
                  <Bar
                    name="Play Rate"
                    dataKey="games"
                    fill={themeColors.primary}
                    fillOpacity={0.8}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Map Bar Chart View - for map type in compact mode */}
        {type === 'map' && viewMode === 'chart' && (
          <div className="flex-1 min-h-0 pl-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mapChartData}
                layout="vertical"
                stackOffset="expand"
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#374151" opacity={0.3} />
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={80}
                  tick={{ fill: '#9ca3af', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#374151', opacity: 0.2 }}
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    border: '1px solid #374151',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                  formatter={(value: any, name: any, props: any) => {
                    const total = props.payload.games
                    const percentage = total > 0 ? (value / total * 100).toFixed(1) : '0.0'
                    return [`${value} (${percentage}%)`, name === 'wins' ? 'Wins' : name === 'losses' ? 'Losses' : 'Draws']
                  }}
                />
                <Bar name="Wins" dataKey="wins" stackId="a" fill={themeColors.primary} radius={[0, 0, 0, 0]} barSize={16} />
                <Bar name="Draws" dataKey="draws" stackId="a" fill="#9ca3af" radius={[0, 0, 0, 0]} barSize={16} />
                <Bar name="Losses" dataKey="losses" stackId="a" fill="#f43f5e" radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Grid View - original grid display */}
        {viewMode === 'grid' && (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="grid grid-cols-2 gap-2">
                {paginatedData.map((item, index) => (
                  <div key={getName(item)} className="space-y-1 p-2 bg-gray-800/30 rounded-lg hover:bg-gray-800/50 transition-colors">
                    <div className="flex justify-between items-start">
                      <span className="text-xs text-gray-300 truncate flex-1">{getName(item)}</span>
                      <span className="text-xs text-gray-500 ml-1">#{startIndex + index + 1}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-gray-700/30 mt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-gray-500 uppercase">WR</span>
                        <span
                          className={`text-xs font-bold ${item.winRate >= 55
                            ? 'text-green-400'
                            : item.winRate >= 50
                              ? 'text-yellow-400'
                              : item.winRate >= 45
                                ? 'text-orange-400'
                                : 'text-red-400'
                            }`}
                        >
                          {item.winRate.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-gray-300 font-medium">{item.games.toLocaleString()}</span>
                        <span className="text-[10px] text-gray-500 uppercase">Games</span>
                      </div>
                    </div>

                    <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${item.winRate >= 55
                          ? 'bg-gradient-to-r from-green-500 to-emerald-500'
                          : item.winRate >= 50
                            ? 'bg-gradient-to-r from-yellow-500 to-amber-500'
                            : item.winRate >= 45
                              ? 'bg-gradient-to-r from-orange-500 to-red-500'
                              : 'bg-gradient-to-r from-red-500 to-pink-500'
                          }`}
                        style={{ width: `${Math.min(item.winRate, 100)}%` }}
                      />
                    </div>

                    <div className="text-xs text-gray-400">
                      Play Rate: {item.pickRate.toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Pagination */}
            {sortedData.length > ITEMS_PER_PAGE && (
              <div className="pt-2 border-t border-gray-700/30 flex items-center justify-between">
                <div className="text-xs text-gray-500">
                  {startIndex + 1}-{Math.min(endIndex, sortedData.length)} of {sortedData.length}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="p-1 hover:bg-gray-700/50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4 text-gray-400" />
                  </button>
                  <span className="text-xs text-gray-400">
                    Page {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1 hover:bg-gray-700/50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  // Normal (detailed) mode rendering
  if (!displayData || displayData.length === 0) {
    return (
      <div className="rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 p-6">
        <div className="text-center py-8">
          <Target className="w-12 h-12 text-gray-500 mx-auto mb-3" />
          <h3 className="font-semibold text-white mb-1">No {type === 'map' ? 'Map' : 'Mode'} Data Available</h3>
          <p className="text-sm text-gray-400">No {type === 'map' ? 'map' : 'mode'} statistics found for {brawlerName}</p>
        </div>
      </div>
    )
  }

  const maxGames = Math.max(...displayData.map((item) => item.games))

  return (
    <div className="rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-purple-900/30 rounded-lg">
            <Target className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h3 className="font-semibold text-white">Best {type === 'map' ? 'Maps' : 'Game Modes'}</h3>
            <p className="text-sm text-gray-400">Performance by {type === 'map' ? 'map' : 'mode'} for {brawlerName}</p>
          </div>
        </div>

        {/* View Toggle for Detailed View */}
        {type === 'mode' && (
          <div className="flex bg-gray-800/50 rounded-lg p-1">
            <button
              onClick={() => setViewMode('radar')}
              className={`px-3 py-1.5 text-sm rounded-md flex items-center gap-2 transition-all ${viewMode === 'radar'
                ? 'bg-primary/20 text-primary shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
            >
              📊 Radar
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 text-sm rounded-md flex items-center gap-2 transition-all ${viewMode === 'grid'
                ? 'bg-primary/20 text-primary shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
            >
              📋 Grille
            </button>
          </div>
        )}

        {/* View Toggle for Map Detailed View */}
        {type === 'map' && (
          <div className="flex bg-gray-800/50 rounded-lg p-1">
            <button
              onClick={() => setViewMode('chart')}
              className={`px-3 py-1.5 text-sm rounded-md flex items-center gap-2 transition-all ${viewMode === 'chart'
                ? 'bg-primary/20 text-primary shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
            >
              📊 Graph
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 text-sm rounded-md flex items-center gap-2 transition-all ${viewMode === 'grid'
                ? 'bg-primary/20 text-primary shadow-sm'
                : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
            >
              📋 Grille
            </button>
          </div>
        )}
      </div>

      {/* Stats Grid or Charts */}
      {/* 1. Radar Chart for Modes */}
      {type === 'mode' && viewMode === 'radar' ? (
        <div className="h-[400px] w-full bg-gray-800/20 rounded-xl border border-gray-700/30 p-4 flex flex-row gap-6 overflow-hidden">
          {/* Left: Win Rate Radar */}
          <div className="flex-1 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="70%" data={competitiveData} margin={{ top: 10, right: 10, bottom: 10, left: 10 }}>
                <PolarGrid
                  stroke="#374151"
                  strokeOpacity={0.5}
                />
                <PolarAngleAxis
                  dataKey="mode"
                  tick={{ fill: '#9ca3af', fontSize: 13, fontWeight: 500 }}
                  tickLine={false}
                />
                <PolarRadiusAxis
                  domain={[0, 100]}
                  tick={{ fill: '#6b7280', fontSize: 11 }}
                  tickCount={6}
                  axisLine={false}
                />
                <Radar
                  name="Win Rate %"
                  dataKey="winRate"
                  stroke={themeColors.primary}
                  fill={themeColors.primary}
                  fillOpacity={0.5}
                  strokeWidth={3}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    border: '1px solid #374151',
                    borderRadius: '12px',
                    color: '#fff',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
                  }}
                  formatter={(value: any) => [`${Number(value).toFixed(1)}%`, 'Win Rate %']}
                  labelFormatter={(label) => <span className="font-semibold text-primary">{label}</span>}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Right: Pick Rate Bars - CORRIGÉ ICI */}
          <div className="flex-1 min-w-0 px-4 pb-10">
            <div className="h-full flex flex-col justify-center">
              <div className="text-center mb-2">
                <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Play Rate by Mode</h4>
              </div>
              <ResponsiveContainer width="100%" height="80%">
                <BarChart
                  data={competitiveData}
                  margin={{ top: 5, right: 30, left: 35, bottom: 5 }}
                  barCategoryGap="25%"
                  barSize={22}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.3} />
                  <XAxis
                    dataKey="abbr"
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    height={24}
                    padding={{ left: 10, right: 10 }}
                  />
                  <YAxis
                    tick={{ fill: '#9ca3af', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) => `${val}`}
                    width={40}
                    domain={[0, 'auto']}
                  />
                  <Tooltip
                    cursor={{ fill: '#374151', opacity: 0.2 }}
                    contentStyle={{
                      backgroundColor: '#1f2937',
                      border: '1px solid #374151',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px'
                    }}
                    formatter={(value) => [`${Number(value)}`, 'Play Rate']}
                    labelFormatter={(label, payload) => payload?.[0]?.payload?.mode || label}
                  />
                  <Bar
                    name="Play Rate"
                    dataKey="games"
                    fill={themeColors.primary}
                    fillOpacity={0.8}
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : type === 'map' && viewMode === 'chart' ? (
        // 2. Stacked Bar Chart for Top 10 Maps
        <div className="h-[500px] w-full bg-gray-800/20 rounded-xl border border-gray-700/30 p-6">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={mapChartData}
              layout="vertical"
              stackOffset="expand"
              margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#374151" opacity={0.3} />
              <XAxis
                type="number"
                tickFormatter={(value) => `${(value * 100).toFixed(0)}%`}
                tick={{ fill: '#9ca3af', fontSize: 12 }}
                domain={[0, 1]}
              />
              <YAxis
                dataKey="name"
                type="category"
                width={150}
                tick={{ fill: '#e5e7eb', fontSize: 13, fontWeight: 500 }}
                tickLine={false}
                axisLine={{ stroke: '#4b5563' }}
              />
              <Tooltip
                cursor={{ fill: '#374151', opacity: 0.2 }}
                contentStyle={{
                  backgroundColor: '#1f2937',
                  border: '1px solid #374151',
                  borderRadius: '12px',
                  color: '#fff',
                  boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
                }}
                formatter={(value: any, name: any, props: any) => {
                  const total = props.payload.games
                  const percentage = total > 0 ? (value / total * 100).toFixed(1) : '0.0'
                  return [`${value} (${percentage}%)`, name === 'wins' ? 'Wins' : name === 'losses' ? 'Losses' : 'Draws']
                }}
                labelFormatter={(label) => <span className="font-semibold text-blue-300">{label}</span>}
              />
              <Legend verticalAlign="top" height={36} iconType="circle" />
              <Bar name="Wins" dataKey="wins" stackId="a" fill={themeColors.primary} fillOpacity={0.9} radius={[0, 0, 0, 0]} barSize={24} />
              <Bar name="Draws" dataKey="draws" stackId="a" fill="#9ca3af" fillOpacity={0.9} radius={[0, 0, 0, 0]} barSize={24} />
              <Bar name="Losses" dataKey="losses" stackId="a" fill="#f43f5e" fillOpacity={0.9} radius={[0, 4, 4, 0]} barSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        // 3. Grid View
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayData.map((item, index) => {
            const itemName = getName(item)
            return (
              <div
                key={itemName}
                className={`p-4 rounded-xl border transition-all hover:scale-[1.02] ${getModeColor(
                  itemName
                )} ${index === 0 ? 'border-blue-500/30' : 'border-gray-700/50'}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center space-x-3">
                    <div className="text-2xl">{getModeIcon(itemName)}</div>
                    <div>
                      <h4 className="font-semibold text-white">{itemName}</h4>
                      <div className="text-xs text-gray-400">#{index + 1} best {type === 'map' ? 'map' : 'mode'}</div>
                    </div>
                  </div>

                  {index === 0 && (
                    <span className="px-2 py-1 bg-yellow-900/30 text-yellow-300 text-xs font-medium rounded">
                      Best
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {/* Win Rate */}
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-400">Win Rate</span>
                      <span
                        className={`font-bold ${item.winRate >= 60 ? 'text-green-400' : item.winRate >= 52 ? 'text-yellow-400' : 'text-gray-300'
                          }`}
                      >
                        {item.winRate.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-gray-800/50 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${item.winRate >= 60
                          ? 'bg-gradient-to-r from-green-500 to-green-400'
                          : item.winRate >= 52
                            ? 'bg-gradient-to-r from-yellow-500 to-yellow-400'
                            : 'bg-gradient-to-r from-gray-500 to-gray-400'
                          }`}
                        style={{ width: `${Math.min(item.winRate, 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Games */}
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-400">Games</span>
                      <span className="font-bold text-blue-400">{item.games.toLocaleString()}</span>
                    </div>
                    <div className="w-full h-2 bg-gray-800/50 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-blue-400"
                        style={{
                          width: `${Math.min((item.games / maxGames) * 100, 100)}%`
                        }}
                      />
                    </div>
                  </div>

                  {/* Pick Rate */}
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-400">Play Rate</span>
                      <span className="font-bold text-purple-400">{item.pickRate.toFixed(1)}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-800/50 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-purple-500 to-purple-400" style={{ width: `${Math.min(item.pickRate, 100)}%` }} />
                    </div>
                  </div>

                  {/* Footer stats */}
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-700/30">
                    <div className="text-center">
                      <div className="flex items-center justify-center mb-1">
                        <Users className="w-3 h-3 text-gray-400 mr-1" />
                        <span className="text-sm font-medium text-white">
                          {Math.round(item.games * (item.winRate / 100)).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-xs text-gray-400">Estimated Wins</div>
                    </div>

                    <div className="text-center">
                      <div className="flex items-center justify-center mb-1">
                        <Trophy className="w-3 h-3 text-gray-400 mr-1" />
                        <span className="text-sm font-medium text-white">
                          {Math.round(item.games * (item.pickRate / 100)).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-xs text-gray-400">Popularity</div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Summary */}
      <div className="mt-6 p-4 rounded-xl bg-gradient-to-r from-gray-800/40 to-gray-900/40 border border-gray-700/50">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-gray-400">Recommended {type === 'map' ? 'Map' : 'Mode'}</div>
            <div className="font-semibold text-white">{displayData[0] ? getName(displayData[0]) : 'N/A'}</div>
          </div>

          <div>
            <div className="text-sm text-gray-400">Best Win Rate</div>
            <div className="font-bold text-green-400">{displayData[0]?.winRate.toFixed(1)}%</div>
          </div>

          <div>
            <div className="text-sm text-gray-400">Total Games Analyzed</div>
            <div className="font-semibold text-white">{displayData.reduce((sum, item) => sum + item.games, 0).toLocaleString()}</div>
          </div>

          <button className="px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white text-sm font-medium rounded-lg transition-all">
            View Details
          </button>
        </div>
      </div>
    </div>
  )
}

// update v1.1
