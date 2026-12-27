'use client'

import {
  Globe,
  Palette,
  Filter,
  Save,
  Eye,
  EyeOff,
  Map as MapIcon,
  Check,
  Search,
  X,
  Languages
} from 'lucide-react'
import { useAppContext } from '../context/Appcontext'
import { useAnalyticsFilters } from '@/context/AnalyticsContext'
import { getAvailableMaps } from '@/lib/analytics/calculations'
import type { Map } from '@/types/brawlers'
import { useEffect, useState, useMemo } from 'react'
import { useAuth } from '@/context/AuthProvider'
import { useTranslation, type Language } from '@/lib/i18n'

export default function SettingsPage() {
  const { settings, updateSettings, saveSettings } = useAppContext()
  const { t, language, setLanguage } = useTranslation()
  const { hiddenMaps, toggleMapVisibility } = useAnalyticsFilters()
  const { accessLevel } = useAuth()
  const isUser = accessLevel >= 1

  const [allMaps, setAllMaps] = useState<Map[]>([])
  const [isLoadingMaps, setIsLoadingMaps] = useState(true)
  const [mapError, setMapError] = useState<string | null>(null)
  const [mapSearch, setMapSearch] = useState('')
  const [savedToast, setSavedToast] = useState(false)

  useEffect(() => {
    async function fetchMaps() {
      try {
        setIsLoadingMaps(true)
        setMapError(null)
        const maps = await getAvailableMaps()
        setAllMaps(maps)
        if (maps.length === 0) {
          setMapError(t('settings.mapLoadError'))
        }
      } catch {
        setMapError(t('settings.mapFetchError'))
      } finally {
        setIsLoadingMaps(false)
      }
    }
    fetchMaps()
  }, [])

  const filteredMaps = useMemo(() => {
    const q = mapSearch.trim().toLowerCase()
    if (!q) return allMaps
    return allMaps.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.mode && m.mode.toLowerCase().includes(q))
    )
  }, [allMaps, mapSearch])

  const regions = [
    { value: 'all', label: t('common.allRegions') },
    { value: 'na', label: 'North America' },
    { value: 'eu', label: 'Europe' },
    { value: 'asia', label: 'Asia' },
  ]

  const timeRanges = [
    { value: 'all', label: t('settings.allTime'), description: t('settings.allTimeDesc') },
    { value: '30days', label: t('settings.last30Days'), description: t('settings.last30DaysDesc') },
    { value: 'custom', label: t('settings.customRange'), description: t('settings.customRangeDesc') },
  ]

  const languages: { id: Language; label: string; native: string }[] = [
    { id: 'en', label: 'English', native: 'EN' },
    { id: 'ja', label: '日本語', native: 'JP' },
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

  const handleApplyComp = () => {
    const compMapEntries: { name: string; mode?: string }[] = [
      // Brawl Ball
      { name: 'Pinball Dreams', mode: 'brawlBall' },
      { name: 'Backyard Bowl', mode: 'brawlBall' },
      { name: 'Pinhole Punt', mode: 'brawlBall' },
      // Gem Grab
      { name: 'Gem Fort', mode: 'gemGrab' },
      { name: 'Hard Rock Mine', mode: 'gemGrab' },
      { name: 'Deathcap Trap', mode: 'gemGrab' },
      // Heist
      { name: 'Kaboom Canyon', mode: 'heist' },
      { name: 'Bridge Too Far', mode: 'heist' },
      { name: 'Hot Potato', mode: 'heist' },
      // Hot Zone
      { name: 'Ring of Fire', mode: 'hotZone' },
      { name: 'Open Business', mode: 'hotZone' },
      { name: 'Parallel Plays', mode: 'hotZone' },
      // Knockout
      { name: 'New Horizons', mode: 'knockout' },
      { name: 'Goldarm Gulch', mode: 'knockout' },
      { name: "Belle's Rock", mode: 'knockout' },
    ]

    allMaps.forEach((m) => {
      const isComp = compMapEntries.some(
        (c) =>
          c.name.toLowerCase() === m.name.toLowerCase() &&
          (!c.mode || !m.mode || c.mode.toLowerCase() === m.mode.toLowerCase())
      )
      const isHidden = hiddenMaps.includes(m.id.toString())
      if (isComp && isHidden) {
        toggleMapVisibility(m.id.toString())
      } else if (!isComp && !isHidden) {
        toggleMapVisibility(m.id.toString())
      }
    })
  }

  const handleSave = () => {
    saveSettings()
    setSavedToast(true)
    setTimeout(() => setSavedToast(false), 2000)
  }

  const visibleCount = allMaps.filter((m) => !hiddenMaps.includes(m.id.toString())).length

  return (
    <div className="w-full space-y-5 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
          <span className="text-primary">{t('settings.title')}</span>
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left Column - Main Settings */}
        <div className="lg:col-span-2 space-y-5">
          {/* Map Visibility Settings */}
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-5 shadow-xl space-y-4">
            <div className="border-b border-white/10 pb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MapIcon className="w-4 h-4 text-primary shrink-0" />
                <div>
                  <h2 className="text-xs font-black uppercase tracking-wider text-white">
                    {t('settings.mapVisibility')}
                  </h2>
                  <p className="text-[10px] text-gray-400 font-bold mt-0.5">
                    {t('settings.mapsVisible', { visible: visibleCount, total: allMaps.length })}
                  </p>
                </div>
              </div>

              {isUser && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleApplyComp}
                    className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg bg-primary text-[var(--color-on-primary)] hover:bg-primary/90 transition-all shadow-md shadow-primary/20"
                  >
                    {t('settings.comp')}
                  </button>
                  <button
                    type="button"
                    onClick={() => hiddenMaps.forEach((id) => toggleMapVisibility(id))}
                    className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg bg-black/40 border border-white/10 text-gray-300 hover:text-white hover:bg-white/10 transition-all"
                  >
                    {t('settings.showAll')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      allMaps.forEach((m) => {
                        if (!hiddenMaps.includes(m.id.toString())) {
                          toggleMapVisibility(m.id.toString())
                        }
                      })
                    }}
                    className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg bg-black/40 border border-white/10 text-gray-300 hover:text-white hover:bg-white/10 transition-all"
                  >
                    {t('settings.hideAll')}
                  </button>
                </div>
              )}
            </div>

            {/* Search maps */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
              <input
                type="text"
                value={mapSearch}
                onChange={(e) => setMapSearch(e.target.value)}
                placeholder={t('common.searchMaps')}
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-primary/60 transition-all"
              />
              {mapSearch && (
                <button
                  type="button"
                  onClick={() => setMapSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
              {isLoadingMaps ? (
                <div className="col-span-full py-10 text-center text-xs font-bold text-gray-500 uppercase tracking-wider">
                  {t('settings.loadingMaps')}
                </div>
              ) : mapError ? (
                <div className="col-span-full py-6 text-center text-red-400 bg-red-500/10 rounded-xl border border-red-500/20 p-4">
                  <p className="text-xs font-bold">{mapError}</p>
                </div>
              ) : filteredMaps.length === 0 ? (
                <div className="col-span-full py-10 text-center text-xs font-bold text-gray-500">
                  {t('settings.noMapsFound')}
                </div>
              ) : (
                filteredMaps.map((map) => {
                  const isHidden = hiddenMaps.includes(map.id.toString())
                  return (
                    <button
                      key={map.id}
                      type="button"
                      onClick={() => isUser && toggleMapVisibility(map.id.toString())}
                      disabled={!isUser}
                      className={`flex items-center px-3 py-2 rounded-xl border text-left transition-all ${
                        !isHidden
                          ? 'bg-[var(--filter-active-bg)] border-[var(--filter-active-border)] text-white shadow-sm'
                          : 'bg-black/35 border-white/10 text-gray-500 hover:border-white/20 hover:text-gray-300'
                      } ${!isUser ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                      {!isHidden ? (
                        <Eye className="w-3.5 h-3.5 text-primary mr-2 shrink-0" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-gray-600 mr-2 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {map.name}
                        </div>
                        {map.mode && (
                          <div className="text-[9px] uppercase tracking-wider text-gray-500 font-bold truncate">
                            {map.mode}
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Data Filters & Region Preferences side-by-side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Data Filters Section */}
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-5 shadow-xl space-y-4">
              <div className="border-b border-white/10 pb-3 flex items-center gap-2.5">
                <Filter className="w-4 h-4 text-primary shrink-0" />
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  {t('settings.defaultTimeRange')}
                </h2>
              </div>

              <div className="space-y-2">
                {timeRanges.map((range) => {
                  const isSelected = settings.timeRange === range.value
                  return (
                    <button
                      key={range.value}
                      type="button"
                      disabled={!isUser}
                      onClick={() => updateSettings({ timeRange: range.value })}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-[var(--filter-active-bg)] border-[var(--filter-active-border)] text-white shadow-md shadow-primary/10'
                          : 'bg-black/40 border-white/10 text-gray-300 hover:border-white/20'
                      } ${!isUser ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div>
                        <div className="text-xs font-black uppercase tracking-wide">
                          {range.label}
                        </div>
                        <div className="text-[10px] text-gray-400 mt-0.5">
                          {range.description}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-primary shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Region Preferences */}
            <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-5 shadow-xl space-y-4">
              <div className="border-b border-white/10 pb-3 flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-primary shrink-0" />
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  {t('settings.defaultRegion')}
                </h2>
              </div>

              <div className="space-y-2">
                {regions.map((reg) => {
                  const isSelected = settings.region === reg.value
                  return (
                    <button
                      key={reg.value}
                      type="button"
                      disabled={!isUser}
                      onClick={() => updateSettings({ region: reg.value })}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-[var(--filter-active-bg)] border-[var(--filter-active-border)] text-white shadow-md shadow-primary/10'
                          : 'bg-black/40 border-white/10 text-gray-300 hover:border-white/20'
                      } ${!isUser ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <span className="text-xs font-black uppercase tracking-wide">
                        {reg.label}
                      </span>
                      {isSelected && (
                        <Check className="w-4 h-4 text-primary shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column - Appearance Settings */}
        <div className="space-y-5">
          <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-5 shadow-xl space-y-5">
            <div className="border-b border-white/10 pb-3 flex items-center gap-2.5">
              <Palette className="w-4 h-4 text-primary shrink-0" />
              <h2 className="text-xs font-black uppercase tracking-wider text-white">
                {t('settings.appearance')}
              </h2>
            </div>

            {/* Color Scheme */}
            <div className="space-y-2">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                {t('settings.accentColor')}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {colorSchemes.map((scheme) => {
                  const isSelected = settings.colorScheme === scheme.id
                  return (
                    <button
                      key={scheme.id}
                      type="button"
                      onClick={() => isUser && updateSettings({ colorScheme: scheme.id })}
                      disabled={!isUser}
                      className={`relative p-2.5 rounded-xl border transition-all text-left ${
                        isSelected
                          ? 'bg-black/60 border-primary ring-1 ring-primary shadow-lg shadow-primary/15'
                          : 'bg-black/40 border-white/10 hover:border-white/25'
                      } ${!isUser ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex flex-col">
                        <div className={`w-full h-6 rounded-lg ${scheme.primary} mb-1.5`} />
                        <div className={`w-full h-2.5 rounded-md ${scheme.secondary} opacity-80`} />
                        <div className="mt-2 text-[11px] font-black text-white truncate">
                          {scheme.name}
                        </div>
                      </div>
                      {isSelected && (
                        <div className="absolute top-1.5 right-1.5 bg-primary text-[var(--color-on-primary)] rounded-full w-5 h-5 flex items-center justify-center shadow">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Language Selector (below Themes) */}
            <div className="space-y-2 pt-3 border-t border-white/10">
              <div className="flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                  {t('settings.language')}
                </span>
              </div>
              <p className="text-[10px] text-gray-500 leading-relaxed">
                {t('settings.languageDesc')}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {languages.map((lang) => {
                  const isSelected = language === lang.id
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setLanguage(lang.id)}
                      className={`relative flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-[var(--filter-active-bg)] border-[var(--filter-active-border)] text-white shadow-md shadow-primary/15'
                          : 'bg-black/40 border-white/10 text-gray-300 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-black text-white">
                          {lang.label}
                        </div>
                        <div className="text-[10px] font-bold text-gray-400">
                          {lang.native}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-primary shrink-0" />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Save Button */}
            {isUser && (
              <button
                type="button"
                onClick={handleSave}
                className="w-full h-11 flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-lg shadow-primary/25 active:scale-[0.98]"
              >
                {savedToast ? (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>{t('settings.saved')}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{t('settings.saveChanges')}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
