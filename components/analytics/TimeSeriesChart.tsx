'use client'

import { useState } from 'react'
import { Calendar, TrendingUp, Users, Trophy, LineChart as LineChartIcon } from 'lucide-react'
import { TimeSeriesData } from '@/types/brawlers'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'
import { useAppContext } from '../../app/context/Appcontext'

import { getThemeColors } from '@/lib/theme'

interface TimeSeriesChartProps {
  data: TimeSeriesData[];
  brawlerName: string;
  isLoading?: boolean;
  compact?: boolean;
  showBanRate?: boolean;
  labelType?: 'play' | 'pick';
}

export default function TimeSeriesChart({
  data,
  brawlerName,
  isLoading = false,
  compact = false,
  showBanRate = false,
  labelType = 'play'
}: TimeSeriesChartProps) {
  const [timeRange, setTimeRange] = useState('30d')
  const { settings } = useAppContext()
  const themeColors = getThemeColors(settings.colorScheme)

  const label = labelType === 'pick' ? 'Picks' : 'Games Played'

  const timeRanges = [
    { value: '7d', label: '7D', days: 7 },
    { value: '30d', label: '30D', days: 30 },
    { value: '90d', label: '90D', days: 90 },
    { value: 'all', label: 'All', days: 99999 },
  ]

  // Filtrer les données selon timeRange
  const selectedRange = timeRanges.find(r => r.value === timeRange) || timeRanges[1];
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - selectedRange.days);

  const filteredData = data.filter(d => {
    if (selectedRange.value === 'all') return true;
    const itemDate = new Date(d.date);
    return itemDate >= cutoffDate;
  });

  // Préparer les données pour Recharts
  const chartData = filteredData.map(d => ({
    date: d.date,
    winRate: d.winRate,
    playRate: d.usage,
    banRate: d.banRate || 0
  }))

  // Si chargement, afficher le skeleton
  if (isLoading) {
    return (
      <div className="rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 p-6 h-full">
        <div className="animate-pulse space-y-4 h-full flex flex-col">
          <div className="h-6 bg-gray-700 rounded w-1/3"></div>
          <div className="flex-1 bg-gray-800/50 rounded"></div>
        </div>
      </div>
    )
  }

  // Si pas de données, afficher un message
  if (!filteredData || filteredData.length === 0) {
    return (
      <div className="flex flex-col h-full w-full">
        {!compact && (
          <div className="flex items-center justify-between mb-6 px-6 pt-6">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <LineChartIcon className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-white">Usage & Win Rate</h3>
                <p className="text-sm text-gray-400">Trend for {brawlerName}</p>
              </div>
            </div>
            <div className="flex space-x-2">
              {timeRanges.map(range => (
                <button
                  key={range.value}
                  onClick={() => setTimeRange(range.value)}
                  className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${timeRange === range.value
                    ? 'bg-primary/20 text-primary border border-primary/30'
                    : 'bg-gray-800/50 text-gray-400 hover:text-white hover:bg-gray-800'
                    }`}
                >
                  {range.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex-1 rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 p-6 flex items-center justify-center">
          <div className="text-center">
            <LineChartIcon className="w-12 h-12 text-gray-500 mx-auto mb-3" />
            <h3 className="font-semibold text-white mb-1">No Time Series Data</h3>
            <p className="text-sm text-gray-400">No historical data available for {brawlerName} in this period.</p>
          </div>
        </div>
      </div>
    )
  }

  // Calculer les statistiques rapidos pour l'affichage (optionnel, on garde l'existant si non-compact)
  const totalGames = filteredData.reduce((sum, item) => sum + item.usage, 0);
  const totalWins = filteredData.reduce((sum, item) => sum + (item.usage * (item.winRate / 100)), 0);
  
  const avgUsage = filteredData.length > 0 ? totalGames / filteredData.length : 0;
  const avgWinRate = totalGames > 0 ? (totalWins / totalGames) * 100 : 0;
  const peakUsage = filteredData.length > 0 ? Math.max(...filteredData.map(item => item.usage)) : 0;

  return (
    <div className={`flex flex-col h-full w-full ${compact ? '' : 'rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 p-6'}`}>
      {/* Header */}
      {!compact && (
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <LineChartIcon className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Usage & Win Rate</h3>
              <p className="text-sm text-gray-400">Trend for {brawlerName}</p>
            </div>
          </div>
          <div className="flex space-x-2">
            {timeRanges.map(range => (
              <button
                key={range.value}
                onClick={() => setTimeRange(range.value)}
                className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${timeRange === range.value
                  ? 'bg-primary/20 text-primary border border-primary/30'
                  : 'bg-gray-800/50 text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
              >
                {range.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stats Overview (Grid) */}
      {!compact && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {/* Usage */}
          <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
            <div className="flex items-center justify-between mb-2">
              <Users className="w-4 h-4 text-secondary" />
              <span className="text-xs text-gray-400">Avg {label}</span>
            </div>
            <div className="text-2xl font-bold text-white">{Math.round(avgUsage)}</div>
          </div>
          {/* Win Rate */}
          <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
            <div className="flex items-center justify-between mb-2">
              <Trophy className="w-4 h-4 text-primary" />
              <span className="text-xs text-gray-400">Avg Win Rate</span>
            </div>
            <div className="text-2xl font-bold text-white">{avgWinRate.toFixed(1)}%</div>
          </div>
          {/* Peak Usage */}
          <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
            <div className="flex items-center justify-between mb-2">
              <TrendingUp className="w-4 h-4 text-secondary" />
              <span className="text-xs text-gray-400">Peak {label}</span>
            </div>
            <div className="text-2xl font-bold text-white">{Math.round(peakUsage)}</div>
          </div>
          {/* Data Points */}
          <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
            <div className="flex items-center justify-between mb-2">
              <Calendar className="w-4 h-4 text-primary" />
              <span className="text-xs text-gray-400">Total Games</span>
            </div>
            <div className="text-2xl font-bold text-white">{totalGames}</div>
          </div>
        </div>
      )}

      {/* RECHARTS AREA CHART */}
      <div className="flex-1 min-h-[200px] w-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              {/* Gradient for Win Rate (Primary) */}
              <linearGradient id="colorWinRate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={themeColors.primary} stopOpacity={0.3} />
                <stop offset="95%" stopColor={themeColors.primary} stopOpacity={0} />
              </linearGradient>
              {/* Gradient for Play Rate (Secondary) */}
              <linearGradient id="colorPlayRate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={themeColors.secondary} stopOpacity={0.2} />
                <stop offset="95%" stopColor={themeColors.secondary} stopOpacity={0} />
              </linearGradient>
              {/* Gradient for Ban Rate (Tertiary - Darkest) */}
              <linearGradient id="colorBanRate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={themeColors.tertiary} stopOpacity={0.3} />
                <stop offset="95%" stopColor={themeColors.tertiary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} vertical={false} />
            <XAxis
              dataKey="date"
              stroke="#9ca3af"
              fontSize={10}
              tickLine={false}
              axisLine={false}
              minTickGap={30}
            />
            {/* Left Axis: Win Rate */}
            <YAxis
              yAxisId="left"
              stroke={themeColors.primary}
              fontSize={10}
              tickLine={false}
              axisLine={false}
              domain={[30, 80]}
              unit="%"
            />
            {/* Right Axis: Pick/Play Rate */}
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke={themeColors.secondary}
              fontSize={10}
              tickLine={false}
              axisLine={false}
              domain={[0, 'auto']}
            />
            {showBanRate && (
              <YAxis
                yAxisId="ban"
                orientation="right"
                stroke={themeColors.tertiary}
                fontSize={10}
                tickLine={false}
                axisLine={false}
                domain={[0, 'auto']}
                hide={true} // Hidden axis but used for range
              />
            )}
            <Tooltip
              contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', borderRadius: '0.5rem' }}
              itemStyle={{ color: '#e5e7eb' }}
              labelStyle={{ color: '#9ca3af', marginBottom: '0.5rem' }}
            />

            {/* Win Rate Area (Primary - Lighter) */}
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="winRate"
              name="Win Rate"
              stroke={themeColors.primary}
              fillOpacity={1}
              fill="url(#colorWinRate)"
              strokeWidth={3}
              dot={false}
            />

            {/* Play/Pick Rate Area (Secondary - Continuous) */}
            <Area
              yAxisId="right"
              type="monotone"
              dataKey="playRate"
              name={label}
              stroke={themeColors.secondary}
              fillOpacity={1}
              fill="url(#colorPlayRate)"
              strokeWidth={2}
              dot={false}
            />

            {/* Ban Rate Area (Tertiary - Darkest) */}
            {showBanRate && (
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="banRate"
                name="Ban Rate"
                stroke={themeColors.tertiary}
                fillOpacity={1}
                fill="url(#colorBanRate)"
                strokeWidth={2}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// update v1.1
