'use client'

import { useState, useEffect } from 'react'
import { Search, Filter, Grid, List, Star, Zap, Shield, Heart, X, BarChart2, Users } from 'lucide-react'
import BrawlerCard from '@/components/brawlercard'
import Image from 'next/image'

interface Brawler {
  id: number
  name: string
  rarity: string
  class: string
  health: number
  attack: number
  defense: number
  utility: number
  starPowers?: Array<{ id: number; name: string }>
  gadgets?: Array<{ id: number; name: string }>
}

interface BrawlersData {
  items: Brawler[]
}

const RARITY_ORDER = ['Common', 'Rare', 'Super Rare', 'Epic', 'Mythic', 'Legendary']

const RARITY_COLORS: Record<string, string> = {
  Common: '#9ca3af',
  Rare: '#60a5fa',
  'Super Rare': '#a78bfa',
  Epic: '#f472b6',
  Mythic: '#fb923c',
  Legendary: '#facc15',
}

const CLASS_COLORS: Record<string, string> = {
  'Damage Dealer': '#f87171',
  Tank: '#60a5fa',
  Controller: '#c084fc',
  Support: '#4ade80',
}

const SLOT_COLORS = ['#3b82f6', '#a855f7', '#10b981']
const SLOT_BG = ['bg-blue-500/20 border-blue-500', 'bg-purple-500/20 border-purple-500', 'bg-emerald-500/20 border-emerald-500']
const SLOT_TEXT = ['text-blue-300', 'text-purple-300', 'text-emerald-300']

function StatBar({ label, value, max, color, compare }: {
  label: string; value: number; max: number; color: string; compare?: number[]
}) {
  const pct = Math.min((value / max) * 100, 100)
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-400 mb-1">
        <span>{label}</span>
        <span className="font-semibold text-white">{label === 'Health' ? value : `${value}/${max}`}</span>
      </div>
      <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
    </div>
  )
}

export default function BrawlersPage() {
  const [brawlers, setBrawlers] = useState<Brawler[]>([])
  const [filteredBrawlers, setFilteredBrawlers] = useState<Brawler[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [rarityFilter, setRarityFilter] = useState('all')
  const [classFilter, setClassFilter] = useState('all')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [selectedBrawlers, setSelectedBrawlers] = useState<Brawler[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  const rarities = ['All', 'Common', 'Rare', 'Super Rare', 'Epic', 'Mythic', 'Legendary']
  const classes = ['All', 'Damage Dealer', 'Tank', 'Controller', 'Support']

  useEffect(() => {
    const fetchBrawlers = async () => {
      try {
        const response = await fetch('/data/brawlers.json')
        const data: BrawlersData = await response.json()
        setBrawlers(data.items)
        setFilteredBrawlers(data.items)
      } catch (error) {
        console.error('Error loading brawlers:', error)
      } finally {
        setLoading(false)
      }
    }
    fetchBrawlers()
  }, [])

  useEffect(() => {
    let filtered = brawlers
    if (searchTerm) {
      filtered = filtered.filter(b => b.name.toLowerCase().includes(searchTerm.toLowerCase()))
    }
    if (rarityFilter !== 'all') {
      filtered = filtered.filter(b => b.rarity === rarityFilter)
    }
    if (classFilter !== 'all') {
      filtered = filtered.filter(b => b.class === classFilter)
    }
    setFilteredBrawlers(filtered)
  }, [searchTerm, rarityFilter, classFilter, brawlers])

  const handleSelect = (brawler: Brawler) => {
    setSelectedBrawlers(prev => {
      const idx = prev.findIndex(b => b.id === brawler.id)
      if (idx !== -1) {
        // deselect
        return prev.filter(b => b.id !== brawler.id)
      }
      if (prev.length >= 3) return prev // max 3
      return [...prev, brawler]
    })
  }

  const removeSelected = (id: number) => {
    setSelectedBrawlers(prev => prev.filter(b => b.id !== id))
  }

  const clearSelection = () => setSelectedBrawlers([])

  const stats = {
    total: brawlers.length,
    legendaries: brawlers.filter(b => b.rarity === 'Legendary').length,
    highestHealth: brawlers.length ? Math.max(...brawlers.map(b => b.health)) : 0,
    averageAttack: brawlers.length
      ? (brawlers.reduce((sum, b) => sum + b.attack, 0) / brawlers.length).toFixed(1)
      : '0',
  }

  const compareStats = [
    { label: 'Health', key: 'health' as const, max: 8000, color: '#f87171' },
    { label: 'Attack', key: 'attack' as const, max: 10, color: '#facc15' },
    { label: 'Defense', key: 'defense' as const, max: 10, color: '#60a5fa' },
    { label: 'Utility', key: 'utility' as const, max: 10, color: '#c084fc' },
  ]

  return (
    <div className="space-y-8 pb-32">
      {/* Header */}
      <div>
        <h1 className="text-4xl font-bold text-white mb-2">Brawlers Database</h1>
        <p className="text-gray-400">
          Complete stats and analytics for all {stats.total} brawlers
        </p>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-gradient-to-br from-gray-800/40 to-gray-900/40 border border-gray-700/50">
          <div className="text-2xl font-bold text-white">{stats.total}</div>
          <div className="text-sm text-gray-400">Total Brawlers</div>
        </div>
        <div className="p-4 rounded-xl bg-gradient-to-br from-gray-800/40 to-gray-900/40 border border-gray-700/50">
          <div className="text-2xl font-bold text-yellow-400">{stats.legendaries}</div>
          <div className="text-sm text-gray-400">Legendary Brawlers</div>
        </div>
        <div className="p-4 rounded-xl bg-gradient-to-br from-gray-800/40 to-gray-900/40 border border-gray-700/50">
          <div className="text-2xl font-bold text-red-400">{stats.highestHealth}</div>
          <div className="text-sm text-gray-400">Highest Health</div>
        </div>
        <div className="p-4 rounded-xl bg-gradient-to-br from-gray-800/40 to-gray-900/40 border border-gray-700/50">
          <div className="text-2xl font-bold text-yellow-400">{stats.averageAttack}</div>
          <div className="text-sm text-gray-400">Avg. Attack</div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="glass-effect p-4 rounded-xl border border-gray-700/50">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                placeholder="Search brawlers..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-gray-900/50 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500/50"
              />
            </div>
          </div>

          {/* Rarity Filter */}
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-yellow-500" />
            <select
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value)}
              className="bg-gray-900/50 border border-gray-700/50 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500/50"
            >
              {rarities.map(rarity => (
                <option key={rarity} value={rarity === 'All' ? 'all' : rarity}>
                  {rarity}
                </option>
              ))}
            </select>
          </div>

          {/* Class Filter */}
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-500" />
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="bg-gray-900/50 border border-gray-700/50 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500/50"
            >
              {classes.map(cls => (
                <option key={cls} value={cls === 'All' ? 'all' : cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* View Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded-lg ${viewMode === 'grid' ? 'bg-blue-500/20 text-blue-300' : 'bg-gray-800/50 text-gray-400 hover:text-white'}`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 rounded-lg ${viewMode === 'list' ? 'bg-blue-500/20 text-blue-300' : 'bg-gray-800/50 text-gray-400 hover:text-white'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Selection Hint / Selected Bar */}
      <div className="flex items-center justify-between">
        <div className="text-gray-400">
          Showing <span className="text-white font-semibold">{filteredBrawlers.length}</span> of {stats.total} brawlers
        </div>
        <div className="flex items-center gap-3">
          {selectedBrawlers.length > 0 ? (
            <>
              <div className="flex items-center gap-2">
                {selectedBrawlers.map((b, i) => (
                  <div
                    key={b.id}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${SLOT_BG[i]} ${SLOT_TEXT[i]}`}
                  >
                    <span>{b.name}</span>
                    <button onClick={() => removeSelected(b.id)} className="hover:text-white transition-colors">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
              {selectedBrawlers.length >= 2 && (
                <button
                  onClick={() => setCompareOpen(true)}
                  className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 text-white text-xs font-semibold hover:from-blue-500 hover:to-purple-500 transition-all shadow-lg shadow-blue-900/30"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  Compare
                </button>
              )}
              <button
                onClick={clearSelection}
                className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
              >
                Clear
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Users className="w-4 h-4" />
              <span>Click up to 3 brawlers to compare</span>
            </div>
          )}
        </div>
      </div>

      {/* Brawlers Grid */}
      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      ) : filteredBrawlers.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed border-gray-700/50 rounded-2xl">
          <Search className="w-12 h-12 text-gray-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-300 mb-2">No brawlers found</h3>
          <p className="text-gray-500">Try adjusting your search or filters</p>
        </div>
      ) : (
        <div className={`${viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' : 'space-y-4'} gap-6`}>
          {filteredBrawlers.map((brawler) => {
            const selIdx = selectedBrawlers.findIndex(b => b.id === brawler.id)
            return (
              <BrawlerCard
                key={brawler.id}
                brawler={brawler}
                isSelected={selIdx !== -1}
                selectionIndex={selIdx}
                selectionDisabled={selectedBrawlers.length >= 3 && selIdx === -1}
                onSelect={handleSelect}
              />
            )
          })}
        </div>
      )}

      {/* ── Comparison Panel ── */}
      {compareOpen && selectedBrawlers.length >= 2 && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setCompareOpen(false)}
        >
          <div
            className="w-full max-w-4xl mb-0 rounded-t-3xl bg-gradient-to-b from-gray-900 to-gray-950 border-t border-x border-gray-700/60 shadow-2xl p-6 animate-slideUp"
            onClick={e => e.stopPropagation()}
          >
            {/* Panel Header */}
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <BarChart2 className="w-5 h-5 text-blue-400" />
                <h2 className="text-xl font-bold text-white">Brawler Comparison</h2>
              </div>
              <button
                onClick={() => setCompareOpen(false)}
                className="p-2 rounded-lg bg-gray-800/50 hover:bg-gray-700/50 text-gray-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Brawler Headers */}
            <div
              className="grid gap-4 mb-6"
              style={{ gridTemplateColumns: `160px repeat(${selectedBrawlers.length}, 1fr)` }}
            >
              <div />
              {selectedBrawlers.map((b, i) => (
                <div key={b.id} className="flex flex-col items-center gap-2">
                  <div className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 ${SLOT_BG[i]} ${i === 0 ? 'border-blue-500' : i === 1 ? 'border-purple-500' : 'border-emerald-500'}`}>
                    <Image
                      src={`/brawlers/${b.id}.png`}
                      alt={b.name}
                      fill
                      className="object-contain p-1"
                      onError={(e: any) => { e.currentTarget.src = `https://cdn.brawlify.com/brawlers/borderless/${b.id}.png` }}
                    />
                  </div>
                  <div className="text-center">
                    <div className={`font-bold text-sm ${SLOT_TEXT[i]}`}>{b.name}</div>
                    <div className="text-xs text-gray-500">{b.class}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Stat Rows */}
            <div className="space-y-4">
              {compareStats.map(stat => {
                const values = selectedBrawlers.map(b => b[stat.key])
                const maxVal = Math.max(...values)
                return (
                  <div
                    key={stat.label}
                    className="grid gap-4 items-center"
                    style={{ gridTemplateColumns: `160px repeat(${selectedBrawlers.length}, 1fr)` }}
                  >
                    <div className="text-sm text-gray-400 font-medium">{stat.label}</div>
                    {selectedBrawlers.map((b, i) => {
                      const val = b[stat.key]
                      const pct = Math.min((val / stat.max) * 100, 100)
                      const isTop = val === maxVal
                      return (
                        <div key={b.id}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className={isTop ? 'text-white font-bold' : 'text-gray-400'}>{val}{stat.label !== 'Health' ? `/${stat.max}` : ''}</span>
                            {isTop && <span className="text-[10px] text-green-400 font-semibold">BEST</span>}
                          </div>
                          <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{
                                width: `${pct}%`,
                                background: isTop ? stat.color : `${stat.color}66`,
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>

            {/* Rarity / Star Powers / Gadgets summary */}
            <div
              className="grid gap-4 mt-6 pt-5 border-t border-gray-800"
              style={{ gridTemplateColumns: `160px repeat(${selectedBrawlers.length}, 1fr)` }}
            >
              <div className="text-sm text-gray-400 font-medium">Rarity</div>
              {selectedBrawlers.map((b, i) => (
                <div key={b.id} className="text-sm font-semibold" style={{ color: RARITY_COLORS[b.rarity] ?? '#9ca3af' }}>
                  {b.rarity}
                </div>
              ))}

              <div className="text-sm text-gray-400 font-medium">Star Powers</div>
              {selectedBrawlers.map((b, i) => (
                <div key={b.id} className={`text-sm font-bold ${SLOT_TEXT[i]}`}>
                  {(b.starPowers ?? []).length}
                </div>
              ))}

              <div className="text-sm text-gray-400 font-medium">Gadgets</div>
              {selectedBrawlers.map((b, i) => (
                <div key={b.id} className={`text-sm font-bold ${SLOT_TEXT[i]}`}>
                  {(b.gadgets ?? []).length}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky bottom bar when brawlers are selected */}
      {selectedBrawlers.length > 0 && !compareOpen && (
        <div className="fixed bottom-0 left-0 right-0 z-40 flex justify-center pointer-events-none">
          <div className="pointer-events-auto mx-4 mb-4 w-full max-w-2xl">
            <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-gray-900/95 border border-gray-700/60 shadow-2xl backdrop-blur-md">
              <Users className="w-5 h-5 text-gray-400 shrink-0" />
              <div className="flex items-center gap-2 flex-1 flex-wrap">
                {/* Empty slots */}
                {Array.from({ length: 3 }).map((_, i) => {
                  const b = selectedBrawlers[i]
                  return b ? (
                    <div
                      key={b.id}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${SLOT_BG[i]} ${SLOT_TEXT[i]} text-xs font-semibold`}
                    >
                      <span>{b.name}</span>
                      <button onClick={() => removeSelected(b.id)} className="hover:text-white transition-colors">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={i}
                      className="px-3 py-1.5 rounded-xl border border-dashed border-gray-700 text-gray-600 text-xs"
                    >
                      + Pick brawler
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selectedBrawlers.length >= 2 && (
                  <button
                    onClick={() => setCompareOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white text-sm font-semibold hover:from-blue-500 hover:to-purple-500 transition-all shadow-lg"
                  >
                    <BarChart2 className="w-4 h-4" />
                    Compare
                  </button>
                )}
                <button
                  onClick={clearSelection}
                  className="p-2 rounded-xl bg-gray-800/50 text-gray-500 hover:text-gray-300 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// update v1.1
