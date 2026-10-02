'use client'

import {
  Bell,
  Globe,
  Shield,
  User,
  Palette,
  Calendar,
  Filter,
  Save,
  Eye,
  EyeOff,
  BarChart3,
  Map as MapIcon
} from 'lucide-react'
import { useAppContext } from '../context/Appcontext'
import { useAnalyticsFilters } from '@/context/AnalyticsContext'
import { getAvailableMaps } from '@/lib/analytics/calculations'
import type { Map } from '@/types/brawlers'
import ThemeToggle from '../../components/ThemeToggle'
import { useEffect, useState } from 'react'
import { useAuth } from '@/context/AuthProvider'

export default function SettingsPage() {
  const { settings, updateSettings, saveSettings } = useAppContext()
  // Use the same hook to access the hidden global state
  const { hiddenMaps, toggleMapVisibility } = useAnalyticsFilters()
  const { accessLevel } = useAuth()
  const isAdmin = accessLevel === 3
  const isPro = accessLevel >= 2
  const isUser = accessLevel >= 1

  const [allMaps, setAllMaps] = useState<Map[]>([])

  const [isLoadingMaps, setIsLoadingMaps] = useState(true)
  const [mapError, setMapError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchMaps() {
      try {
        setIsLoadingMaps(true)
        setMapError(null)
        const maps = await getAvailableMaps()
        setAllMaps(maps)
        if (maps.length === 0) {
          setMapError("No maps found or loading blocked by the browser.")
        }
      } catch (e) {
        setMapError("Error fetching maps.")
      } finally {
        setIsLoadingMaps(false)
      }
    }
    fetchMaps()
  }, [])

  const regions = [
    { value: 'all', label: 'All Regions' },
    { value: 'na', label: 'North America' },
    { value: 'eu', label: 'Europe' },
    { value: 'asia', label: 'Asia' },
  ]

  const timeRanges = [
    { value: 'all', label: 'All Time', description: 'Show all available data' },
    { value: '30days', label: 'Last 30 Days', description: 'Recent meta trends' },
    { value: 'custom', label: 'Custom Range', description: 'Choose specific dates' },
  ]

  const colorSchemes = [
    { id: 'blue', name: 'Ocean Blue', primary: 'bg-blue-500', secondary: 'bg-blue-700' },
    { id: 'green', name: 'Forest Green', primary: 'bg-green-500', secondary: 'bg-green-700' },
    { id: 'purple', name: 'Royal Purple', primary: 'bg-purple-500', secondary: 'bg-purple-700' },
    { id: 'red', name: 'Crimson Red', primary: 'bg-red-500', secondary: 'bg-red-700' },
    { id: 'orange', name: 'Sunset Orange', primary: 'bg-orange-500', secondary: 'bg-orange-700' },
    { id: 'teal', name: 'Aqua Teal', primary: 'bg-teal-500', secondary: 'bg-teal-700' },
    { id: 'yellow', name: 'Cyber Yellow', primary: 'bg-yellow-400', secondary: 'bg-yellow-700' },
    { id: 'white', name: 'Pure White', primary: 'bg-white', secondary: 'bg-slate-400' },
  ]

  const displayDensities = [
    { id: 'compact', name: 'Compact', description: 'More content, less space' },
    { id: 'comfortable', name: 'Comfortable', description: 'Balance between content and space' },
    { id: 'spacious', name: 'Spacious', description: 'More space, less content' },
  ]

  return (
    <div className="max-w-6xl mx-auto">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
        Settings
      </h1>
      <p className="text-gray-600 dark:text-gray-400 mb-8">
        Customize your Brawlnalytics experience
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column - Main Settings */}
        <div className="lg:col-span-2 space-y-6">
          {/* Data Filters Section */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-6">
            <div className="flex items-center mb-6">
              <div className="p-2 bg-indigo-100 dark:bg-indigo-900 rounded-lg mr-4">
                <Filter className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  Data Filters
                </h2>
                <p className="text-gray-600 dark:text-gray-400">
                  Configure how data is displayed
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {timeRanges.map((range) => (
                <label
                  key={range.value}
                  className={`
                    flex items-start p-4 rounded-lg border cursor-pointer transition-all
                    ${settings.timeRange === range.value
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                      : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'
                    }
                  `}
                >
                  <input
                    type="radio"
                    name="timeRange"
                    value={range.value}
                    checked={settings.timeRange === range.value}
                    disabled={!isUser}
                    onChange={(e) => updateSettings({ timeRange: e.target.value })}
                    className={`mt-1 mr-3 text-blue-600 focus:ring-blue-500 ${!isUser ? 'opacity-50 cursor-not-allowed' : ''}`}
                  />
                  <div>
                    <div className="font-medium text-gray-900 dark:text-white">
                      {range.label}
                    </div>
                    <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      {range.description}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Map Visibility Settings */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center">
                <div className="p-2 bg-pink-100 dark:bg-pink-900 rounded-lg mr-4">
                  <MapIcon className="w-6 h-6 text-pink-600 dark:text-pink-400" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                    Map Visibility
                  </h2>
                  <p className="text-gray-600 dark:text-gray-400">
                    Select which maps to show in the dashboard selector
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {isUser && (
                  <>
                    <button
                      onClick={() => {
                        const compMapEntries: { name: string; mode?: string }[] = [
                          // Bounty
                          { name: "Dry Season", mode: "bounty" },
                          { name: "Hideout", mode: "bounty" },
                          { name: "Layer Cake", mode: "bounty" },
                          // Heist
                          { name: "Hot Potato", mode: "heist" },
                          { name: "Safe Zone", mode: "heist" },
                          { name: "Kaboom Canyon", mode: "heist" },
                          // Hot Zone
                          { name: "Ring of Fire", mode: "hotZone" },
                          { name: "Open Business", mode: "hotZone" },
                          { name: "Dueling Beetles", mode: "hotZone" },
                          // Brawl Ball
                          { name: "Triple Dribble", mode: "brawlBall" },
                          { name: "Beach Ball", mode: "brawlBall" },
                          { name: "Pinhole Punt", mode: "brawlBall" },
                          // Gem Grab
                          { name: "Hard Rock Mine", mode: "gemGrab" },
                          { name: "Deathcap Trap", mode: "gemGrab" },
                          { name: "Crystal Arcade", mode: "gemGrab" },
                          // Knockout
                          { name: "Goldarm Gulch", mode: "knockout" },
                          { name: "Belle's Rock", mode: "knockout" },
                          { name: "Out in the Open", mode: "knockout" }
                        ];

                        allMaps.forEach(m => {
                          const isComp = compMapEntries.some(c => 
                            c.name.toLowerCase() === m.name.toLowerCase() &&
                            (!c.mode || !m.mode || c.mode.toLowerCase() === m.mode.toLowerCase())
                          );
                          const isHidden = hiddenMaps.includes(m.id.toString());
                          // We want to SHOW comp maps (unhide them) and HIDE non-comp maps
                          if (isComp && isHidden) {
                            toggleMapVisibility(m.id.toString());
                          } else if (!isComp && !isHidden) {
                            toggleMapVisibility(m.id.toString());
                          }
                        });
                      }}
                      className="px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
                    >
                      Comp
                    </button>
                    <button
                      onClick={() => {
                        hiddenMaps.forEach(id => toggleMapVisibility(id))
                      }}
                      className="px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
                    >
                      Show All
                    </button>
                    <button
                      onClick={() => {
                        allMaps.forEach(m => {
                          if (!hiddenMaps.includes(m.id.toString())) {
                            toggleMapVisibility(m.id.toString())
                          }
                        })
                      }}
                      className="px-3 py-1.5 text-xs font-medium bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
                    >
                      Hide All
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className={`grid grid-cols-2 md:grid-cols-3 gap-3 ${allMaps.length > 0 ? 'max-h-96' : ''} overflow-y-auto pr-2 custom-scrollbar`}>
              {isLoadingMaps ? (
                <div className="col-span-full py-12 text-center text-gray-500 italic">
                  Loading maps...
                </div>
              ) : mapError ? (
                <div className="col-span-full py-8 text-center text-red-400 bg-red-900/10 rounded-lg border border-red-900/20 p-4">
                  <p className="font-medium">{mapError}</p>
                  <p className="text-xs mt-2 text-red-400/60 uppercase">
                    Tip: Check if an AdBlocker is blocking Supabase.
                  </p>
                </div>
              ) : allMaps.length === 0 ? (
                <div className="col-span-full py-12 text-center text-gray-500 italic">
                  No maps found in the database.
                </div>
              ) : (
                allMaps.map((map) => {
                  const isHidden = hiddenMaps.includes(map.id.toString())
                  return (
                    <button
                      key={map.id}
                      onClick={() => isUser && toggleMapVisibility(map.id.toString())}
                      disabled={!isUser}
                      className={`
                        flex items-center p-3 rounded-lg border text-left transition-all
                        ${!isHidden
                          ? 'border-pink-500 bg-pink-50 dark:bg-pink-900/20'
                          : 'border-gray-200 dark:border-slate-700 opacity-60 hover:opacity-100'
                        }
                        ${!isUser ? 'cursor-not-allowed' : ''}
                      `}
                    >
                      {!isHidden ? (
                        <Eye className="w-4 h-4 text-pink-600 dark:text-pink-400 mr-2 flex-shrink-0" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-gray-400 mr-2 flex-shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className={`text-sm font-medium truncate ${!isHidden ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
                          {map.name}
                        </div>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Region Preferences */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-6">
            <div className="flex items-center mb-6">
              <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg mr-4">
                <Globe className="w-6 h-6 text-purple-600 dark:text-purple-400" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  Region Preferences
                </h2>
                <p className="text-gray-600 dark:text-gray-400">
                  Set your default region for data analysis
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {regions.map((reg) => (
                <label
                  key={reg.value}
                  className={`
                    flex items-center p-4 rounded-lg border cursor-pointer transition-all
                    ${settings.region === reg.value
                      ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/20'
                      : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'
                    }
                  `}
                >
                  <input
                    type="radio"
                    name="region"
                    value={reg.value}
                    checked={settings.region === reg.value}
                    disabled={!isUser}
                    onChange={(e) => updateSettings({ region: e.target.value })}
                    className={`mr-3 text-purple-600 focus:ring-purple-500 ${!isUser ? 'opacity-50 cursor-not-allowed' : ''}`}
                  />
                  <span className="font-medium text-gray-900 dark:text-white">
                    {reg.label}
                  </span>
                </label>
              ))}
            </div>
          </div>


        </div>

        {/* Right Column - Appearance Settings */}
        <div className="space-y-6">
          {/* Appearance Settings */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 p-6">
            <div className="flex items-center mb-6">
              <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg mr-4">
                <Palette className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  Appearance
                </h2>
                <p className="text-gray-600 dark:text-gray-400">
                  Customize the look and feel
                </p>
              </div>
            </div>

            {/* Theme Toggle */}
            <div className="mb-6">
              <div className="font-medium text-gray-900 dark:text-white mb-3">
                Theme
              </div>
              <ThemeToggle />
            </div>

            {/* Color Scheme */}
            <div className="mb-6">
              <div className="font-medium text-gray-900 dark:text-white mb-3">
                Color Scheme
              </div>
              <div className="grid grid-cols-2 gap-3">
                {colorSchemes.map((scheme) => (
                  <button
                    key={scheme.id}
                    onClick={() => isUser && updateSettings({ colorScheme: scheme.id })}
                    disabled={!isUser}
                    className={`
                      relative p-3 rounded-lg border-2 transition-all
                      ${settings.colorScheme === scheme.id
                        ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-800'
                        : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'
                      }
                      ${!isUser ? 'opacity-50 cursor-not-allowed' : ''}
                    `}
                  >
                    <div className="flex flex-col items-center">
                      <div className={`w-full h-8 rounded-md ${scheme.primary} mb-2`}></div>
                      <div className={`w-full h-4 rounded-md ${scheme.secondary}`}></div>
                      <div className="mt-2 text-sm font-medium text-gray-900 dark:text-white">
                        {scheme.name}
                      </div>
                    </div>
                    {settings.colorScheme === scheme.id && (
                      <div className="absolute -top-2 -right-2 bg-blue-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs">
                        ✓
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>



          {/* Save Button */}
          {isUser && (
            <button
              onClick={saveSettings}
              className="w-full flex items-center justify-center space-x-2 py-3 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-semibold rounded-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Save className="w-5 h-5" />
              <span>SAVE CHANGES</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// update v1.1
