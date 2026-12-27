'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { MapPin, ChevronDown, Search } from 'lucide-react'
import { useAnalyticsFilters } from '@/context/AnalyticsContext'
import { useTranslation } from '@/lib/i18n'

interface Map {
  id: number
  name: string
  mode: string
  imageUrl: string
}

interface MapSelectorProps {
  maps: Map[]
  selectedMap: Map | null
  onSelectMap: (map: Map | null) => void
  variant?: 'full' | 'compact'
}

function getMapImageUrl(map: Map): string {
  if (map.name.toLowerCase().trim() === 'all') return '/maps/all.png'
  return map.imageUrl || `/maps/${map.id}.png`
}

export default function MapSelector({ maps, selectedMap, onSelectMap, variant = 'full' }: MapSelectorProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [mapIconStates, setMapIconStates] = useState<Record<string, boolean>>({})
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const [dropdownStyle, setDropdownStyle] = useState<{ top: number; left: number; width: number } | null>(null)
  const portalRootRef = useRef<HTMLDivElement | null>(null)

  const { hiddenMaps } = useAnalyticsFilters()

  const visibleMaps = maps.filter(map => {
    // Always show 'ALL' option if it exists
    if (map.name.toLowerCase().trim() === 'all') return true;
    return !hiddenMaps.includes(map.id.toString());
  })

  const filteredMaps = visibleMaps.filter(map =>
    map.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    map.mode.toLowerCase().includes(searchTerm.toLowerCase())
  )

  useEffect(() => {
    if (selectedMap) {
      const key = `${selectedMap.id}-${selectedMap.name}`
      setMapIconStates(prev => ({ ...prev, [key]: false }))
    }
  }, [selectedMap])

  const handleMapIconError = (map: Map) => {
    const key = `${map.id}-${map.name}`
    setMapIconStates(prev => ({ ...prev, [key]: true }))
  }

  const handleSelectMap = (map: Map | null) => {
    onSelectMap(map)
    setIsOpen(false)
    setSearchTerm('')
  }

  useEffect(() => {
    // create portal root
    const el = document.createElement('div')
    portalRootRef.current = el
    document.body.appendChild(el)
    return () => {
      if (portalRootRef.current && document.body.contains(portalRootRef.current)) {
        document.body.removeChild(portalRootRef.current)
      }
      portalRootRef.current = null
    }
  }, [])

  const openDropdown = () => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownStyle({ top: rect.bottom + window.scrollY, left: rect.left + window.scrollX, width: rect.width })
    }
    setIsOpen(true)
  }

  const closeDropdown = () => {
    setIsOpen(false)
  }

  return (
    <div className="relative">
      {/* Bouton principal */}
      <button
        ref={buttonRef}
        onClick={() => (isOpen ? closeDropdown() : openDropdown())}
        className={`flex items-center justify-between w-full transition-all ${
          variant === 'compact' 
            ? 'px-3 py-2 bg-gray-800/80 border border-gray-700/50 rounded-xl hover:bg-gray-700/80 hover:border-primary/50' 
            : 'p-4 rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 hover:border-primary'
        }`}
      >
        <div className={`flex items-center ${variant === 'compact' ? 'space-x-3' : 'space-x-4'}`}>
          {selectedMap ? (
            <>
              {variant === 'full' ? (
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-gray-900 to-black border border-white shadow-inner flex items-center justify-center">
                  {mapIconStates[`${selectedMap.id}-${selectedMap.name}`] && selectedMap.name.toLowerCase().trim() !== 'all' ? (
                    <MapPin className="w-6 h-6 text-primary m-auto" />
                  ) : (
                    <img
                      src={getMapImageUrl(selectedMap)}
                      alt={selectedMap.name}
                      className="w-full h-full object-cover"
                      onError={() => handleMapIconError(selectedMap)}
                    />
                  )}
                </div>
              ) : (
                <div className="relative w-8 h-8 rounded-lg overflow-hidden bg-gradient-to-br from-gray-900 to-black border border-white/20 shadow-inner flex items-center justify-center flex-shrink-0">
                  {mapIconStates[`${selectedMap.id}-${selectedMap.name}`] && selectedMap.name.toLowerCase().trim() !== 'all' ? (
                    <MapPin className="w-4 h-4 text-primary m-auto" />
                  ) : (
                    <img
                      src={getMapImageUrl(selectedMap)}
                      alt={selectedMap.name}
                      className="w-full h-full object-cover"
                      onError={() => handleMapIconError(selectedMap)}
                    />
                  )}
                </div>
              )}

              <div className="text-left flex flex-col justify-center">
                <span className={`inline-block text-primary rounded font-bold ${variant === 'compact' ? 'text-sm' : 'bg-primary/30 px-2 py-0.5 mb-1'}`}>
                  {selectedMap.name}
                </span>
                {variant === 'full' && (
                  <div className="text-xs text-gray-400 mt-1">
                    ID: {selectedMap.id}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {variant === 'full' ? (
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-gray-900 to-black border border-white shadow-inner flex items-center justify-center">
                  <img
                    src="/maps/all.png"
                    alt="All Maps"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="relative w-8 h-8 rounded-lg overflow-hidden bg-gradient-to-br from-gray-900 to-black border border-white/20 shadow-inner flex items-center justify-center flex-shrink-0">
                  <img
                    src="/maps/all.png"
                    alt="All Maps"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="text-left flex flex-col justify-center">
                <span className={`inline-block rounded-md font-bold ${variant === 'compact' ? 'text-gray-300 text-sm' : 'text-gray-300 bg-gray-500/20 px-2 py-0.5'}`}>
                  {t('common.allMaps')}
                </span>
              </div>
            </>
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''} ${variant === 'compact' ? 'ml-2' : ''}`}
        />
      </button>

      {/* Dropdown */}
      {isOpen && portalRootRef.current && dropdownStyle && createPortal(
        <div style={{ position: 'absolute', top: dropdownStyle.top, left: dropdownStyle.left, width: dropdownStyle.width, zIndex: 2147483647 }}>
          <div className="mt-2 rounded-xl bg-gray-950 border border-gray-700/50 overflow-hidden">
            {/* Recherche */}
            <div className="p-4 border-b border-gray-700/50">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder={t('common.searchMaps')}
                  className="w-full pl-10 pr-4 py-2 bg-gray-800/50 rounded-lg text-white outline-none"
                />
              </div>
            </div>

            {/* Liste */}
            <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 p-3">
                <button
                  onClick={() => { handleSelectMap(null); closeDropdown() }}
                  className="flex flex-col items-center p-2 rounded-lg hover:bg-primary/10 transition"
                >
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-gray-900 to-black mb-1 border border-white shadow-inner flex items-center justify-center">
                    <img
                      src="/maps/all.png"
                      alt="All Maps"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="inline-block text-primary bg-primary/25 px-2 py-0.5 rounded-md text-xs font-medium">
                    All Maps
                  </span>
                </button>

                {filteredMaps.map(map => {
                  const selected = selectedMap?.id === map.id

                  return (
                    <button
                      key={map.id}
                      onClick={() => { handleSelectMap(map); closeDropdown() }}
                      className="flex flex-col items-center p-2 rounded-lg hover:bg-primary/10 transition"
                    >
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-gray-900 to-black mb-1 border border-white shadow-inner flex items-center justify-center">
                        <img
                          src={getMapImageUrl(map)}
                          alt={map.name}
                          className="w-full h-full object-cover"
                          onError={() => handleMapIconError(map)}
                        />
                      </div>

                      <span
                        className={`inline-block text-xs font-medium px-2 py-0.5 rounded transition-all ${selected
                          ? 'text-primary bg-primary/30 font-bold'
                          : 'text-white bg-white/10'
                          }`}
                      >
                        {map.name}
                      </span>

                      <span className="text-xs text-gray-400 mt-0.5">
                        {map.mode}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>, portalRootRef.current
      )}
    </div>
  )
}

// update v1.1
