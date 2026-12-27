'use client'

import { useState, useRef, useEffect } from 'react'
import { Search, ChevronDown } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'

export interface SimpleBrawler {
  id: number;
  name: string;
}

export interface BrawlerSelectorProps {
  brawlers: SimpleBrawler[];
  selectedBrawlers: SimpleBrawler[];
  onSelectBrawlers: (brawlers: SimpleBrawler[]) => void;
  multiple?: boolean;
  max?: number;
}

export default function BrawlerSelector({ brawlers, selectedBrawlers, onSelectBrawlers, multiple = false, max = 10 }: BrawlerSelectorProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [isOpen])

  const filteredBrawlers = brawlers.filter(b =>
    b.name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const removeOne = (id: number, e: React.MouseEvent) => {
    e.stopPropagation()
    onSelectBrawlers(selectedBrawlers.filter(b => b.id !== id))
  }

  return (
    <div className="relative" ref={containerRef}>
      {/* ── Trigger button – fixed height, images fill a wrapping grid ── */}
      <button
        onClick={() => setIsOpen(prev => !prev)}
        className="flex items-center justify-between w-full px-3 py-2 rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 hover:border-primary transition-all duration-300 min-h-[56px]"
      >
        {selectedBrawlers.length === 0 ? (
          /* placeholder */
          <span className="text-gray-400 text-sm">Select up to {max} brawlers</span>
        ) : (
          <div className="flex items-center gap-2 flex-1 min-w-0 group/sel">
            {selectedBrawlers.map(brawler => (
              <div
                key={brawler.id}
                className="relative flex items-center gap-2 shrink-0"
              >
                <div className="relative w-8 h-8 shrink-0">
                  <img
                    src={`/brawlers/${brawler.id}.png`}
                    alt={brawler.name}
                    title={brawler.name}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/brawlers/default.png'
                    }}
                  />
                </div>
                <span className="text-xs font-bold text-white uppercase tracking-wider truncate">
                  {brawler.name}
                </span>
              </div>
            ))}
          </div>
        )}
        <ChevronDown className={`w-4 h-4 text-gray-400 flex-shrink-0 ml-2 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* ── Dropdown ── */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 rounded-xl bg-gradient-to-b from-gray-900 to-gray-950 border border-gray-700/50 shadow-2xl overflow-hidden">
          {/* Search + reset */}
          <div className="p-3 border-b border-gray-700/50 space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                placeholder={t('common.searchBrawlers')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg text-white text-xs placeholder-gray-500 focus:outline-none focus:border-primary/50"
                autoFocus
              />
            </div>
            {multiple && selectedBrawlers.length > 0 && (
              <div className="flex justify-between items-center">
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                  {selectedBrawlers.length}/{max} selected
                </span>
                <button
                  onClick={() => onSelectBrawlers([])}
                  className="text-[10px] text-primary hover:underline font-bold uppercase tracking-wider"
                >
                  {t('common.reset')}
                </button>
              </div>
            )}
          </div>

          {/* Grid of brawlers */}
          <div className="max-h-72 overflow-y-auto custom-scrollbar">
            {filteredBrawlers.length === 0 ? (
              <div className="p-4 text-center text-gray-500 text-xs">{t('common.noResults')}</div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 p-2">
                {filteredBrawlers.map(brawler => {
                  const isSelected = selectedBrawlers.some(b => b.id === brawler.id)
                  const atMax = multiple && !isSelected && selectedBrawlers.length >= max
                  return (
                    <button
                      key={brawler.id}
                      disabled={atMax}
                      onClick={() => {
                        if (multiple) {
                          if (isSelected) {
                            onSelectBrawlers(selectedBrawlers.filter(b => b.id !== brawler.id))
                          } else if (selectedBrawlers.length < max) {
                            onSelectBrawlers([...selectedBrawlers, brawler])
                          }
                        } else {
                          if (isSelected) {
                            onSelectBrawlers([])
                          } else {
                            onSelectBrawlers([brawler])
                            setIsOpen(false)
                          }
                        }
                      }}
                      className={`flex flex-col items-center p-1.5 rounded-lg transition-all disabled:opacity-30 ${
                        isSelected
                          ? 'bg-primary/25 border border-primary/40 ring-1 ring-primary/20'
                          : 'hover:bg-primary/10 bg-gray-800/20 border border-transparent'
                      }`}
                    >
                      <div className={`w-11 h-11 rounded-lg overflow-hidden bg-gradient-to-br from-gray-900 to-black border transition-colors ${isSelected ? 'border-primary' : 'border-gray-700'}`}>
                        <img
                          src={`/brawlers/${brawler.id}.png`}
                          alt={brawler.name}
                          className="w-full h-full object-contain p-0.5"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = '/brawlers/default.png'
                          }}
                        />
                      </div>
                      <span className={`text-[9px] mt-0.5 font-bold truncate w-full text-center ${isSelected ? 'text-primary' : 'text-gray-500'}`}>
                        {brawler.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="p-2 border-t border-gray-700/50 text-[10px] text-gray-500 text-center">
            {filteredBrawlers.length} / {brawlers.length} brawlers
          </div>
        </div>
      )}
    </div>
  )
}

// update v1.1
