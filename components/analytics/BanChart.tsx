// components/analytics/BanChart.tsx
'use client'
import { getThemeColors } from '@/lib/theme'
import { useAppContext } from '../../app/context/Appcontext'

interface BanChartProps {
  type: 'against' | 'with'
  compact?: boolean
}

export default function BanChart({ type, compact = false }: BanChartProps) {
  const { settings } = useAppContext()
  const themeColors = getThemeColors(settings.colorScheme)

  return (
    <div className="h-full flex flex-col">
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4">📊</div>
          <div className="text-gray-400">{type} Ban Chart</div>
          <div className="text-sm text-gray-500 mt-2">
            {compact ? 'Connect to your database' : 'Ready structure for your ban data'}
          </div>
        </div>
      </div>

      {!compact && (
        <div className="mt-4 text-xs text-gray-500">
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2 bg-gray-800/30 rounded">
              <div className="font-medium text-gray-300">Avg Ban Rate</div>
              <div className="text-lg">32.4%</div>
            </div>
            <div className="p-2 bg-gray-800/30 rounded">
              <div className="font-medium text-gray-300">Top Bans</div>
              <div className="text-lg">Shelly, Colt</div>
            </div>
            <div className="p-2 bg-gray-800/30 rounded">
              <div className="font-medium text-gray-300">Pick Rate</div>
              <div className="text-lg">18.7%</div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// update v1.1
