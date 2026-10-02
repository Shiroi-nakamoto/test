'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import { getAllBrawlers } from '@/lib/brawlers'
import Image from 'next/image'
import { 
  Search, X, RefreshCw, Sword, Shield, ChevronRight, 
  Target, Calendar, MapPin, Loader2, TrendingUp, Eye 
} from 'lucide-react'
import { 
  fetchDraftPredictionStats, 
  predictWinProbability, 
  optimizeWeights,
  type DraftPredictionStats, 
  type PredictionResult,
  type PredictionWeights,
  type EngineLevel,
  DEFAULT_WEIGHTS,
  getBestPicks,
  getBestCombinations,
  getImpactPicks,
} from '@/lib/analytics/draftPrediction'
import { getAvailableMaps } from '@/lib/analytics/calculations'
import type { Map as MapType } from '@/types/brawlers'
import MapSelector from '@/components/analytics/MapSelector'

type Phase = 'ban' | 'pick'
type Team = 'A' | 'B'

interface Slot {
  phase: Phase
  team: Team
  brawlerId: number | null
}

const INITIAL_SLOTS: Slot[] = [
  { phase: 'ban', team: 'A', brawlerId: null },
  { phase: 'ban', team: 'A', brawlerId: null },
  { phase: 'ban', team: 'A', brawlerId: null },
  { phase: 'ban', team: 'A', brawlerId: null },
  { phase: 'ban', team: 'A', brawlerId: null },
  { phase: 'ban', team: 'B', brawlerId: null },
  { phase: 'ban', team: 'B', brawlerId: null },
  { phase: 'ban', team: 'B', brawlerId: null },
  { phase: 'ban', team: 'B', brawlerId: null },
  { phase: 'ban', team: 'B', brawlerId: null },
  { phase: 'pick', team: 'A', brawlerId: null },
  { phase: 'pick', team: 'B', brawlerId: null },
  { phase: 'pick', team: 'B', brawlerId: null },
  { phase: 'pick', team: 'A', brawlerId: null },
  { phase: 'pick', team: 'A', brawlerId: null },
  { phase: 'pick', team: 'B', brawlerId: null },
]

function getBrawlerImageUrl(id: number) {
  return `/brawlers/${id}.png`
}

export default function DraftSimulatorPage() {
  const allBrawlers = useMemo(() => getAllBrawlers(), [])
  const [slots, setSlots] = useState<Slot[]>(INITIAL_SLOTS)
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [teamAName, setTeamAName] = useState('Team 1')
  const [teamBName, setTeamBName] = useState('Team 2')

  const [availableMaps, setAvailableMaps] = useState<MapType[]>([])
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null)
  const [period, setPeriod] = useState<string>('30')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')
  const [stats, setStats] = useState<DraftPredictionStats | null>(null)
  const [isLoadingStats, setIsLoadingStats] = useState(false)
  const [prediction, setPrediction] = useState<PredictionResult | null>(null)
  const [showBreakdown, setShowBreakdown] = useState(false)
  const [showBestPicks, setShowBestPicks] = useState(true)

  const [engineLevel, setEngineLevel] = useState<EngineLevel>('flash')
  const [weights, setWeights] = useState<PredictionWeights>(DEFAULT_WEIGHTS)
  const [accuracy, setAccuracy] = useState<number>(0)
  const [isTraining, setIsTraining] = useState(false)

  const firstUnfilledPickIdx = slots.findIndex(s => s.phase === 'pick' && s.brawlerId === null)
  const currentSlotIdx = selectedSlotIdx !== null ? selectedSlotIdx : firstUnfilledPickIdx
  const isDraftComplete = currentSlotIdx === -1
  const currentSlot = currentSlotIdx >= 0 ? slots[currentSlotIdx] : null

  useEffect(() => {
    async function init() {
      const maps = await getAvailableMaps()
      setAvailableMaps(maps)
      if (maps.length > 0) setSelectedMap(maps[0])
    }
    init()
  }, [])

  const loadStats = useCallback(async () => {
    setIsLoadingStats(true)
    try {
      let startDate: string | undefined
      let endDate: string | undefined
      if (period === 'patch') {
        startDate = '2024-08-15'
      } else if (period === 'custom') {
        startDate = customStartDate || undefined
        endDate = customEndDate || undefined
      } else if (period !== 'all') {
        const d = new Date()
        d.setDate(d.getDate() - parseInt(period))
        startDate = d.toISOString().split('T')[0]
      }

      const res = await fetchDraftPredictionStats({
        startDate,
        endDate,
        mapName: selectedMap?.name,
        mode: selectedMap?.mode
      })
      setStats(res)

      setIsTraining(true)
      const { weights: optWeights, accuracy: optAcc } = await optimizeWeights(res, engineLevel)
      setWeights(optWeights)
      setAccuracy(optAcc)
      setIsTraining(false)
    } catch (err) {
      console.error('Failed to load prediction stats:', err)
    } finally {
      setIsLoadingStats(false)
      setIsTraining(false)
    }
  }, [selectedMap, period, engineLevel, customStartDate, customEndDate])

  useEffect(() => {
    loadStats()
  }, [loadStats])

  useEffect(() => {
    if (!stats) return
    const t1 = slots.filter(s => s.phase === 'pick' && s.team === 'A').map(s => s.brawlerId)
    const t2 = slots.filter(s => s.phase === 'pick' && s.team === 'B').map(s => s.brawlerId)
    if ((t1.some(id => id !== null) && t2.some(id => id !== null)) || currentSlotIdx === -1) {
      const res = predictWinProbability(t1, t2, stats, weights, accuracy)
      setPrediction(res)
    } else {
      setPrediction(null)
    }
  }, [slots, stats, currentSlotIdx, weights, accuracy])

  const bestRecommendations = useMemo(() => {
    if (!stats || !currentSlot || currentSlot.phase === 'ban' || isDraftComplete) return { individuals: [], combinations: [] }
    const ourTeam = currentSlot.team === 'A' 
      ? slots.filter(s => s.phase === 'pick' && s.team === 'A').map(s => s.brawlerId)
      : slots.filter(s => s.phase === 'pick' && s.team === 'B').map(s => s.brawlerId)
    const enemyTeam = currentSlot.team === 'A'
      ? slots.filter(s => s.phase === 'pick' && s.team === 'B').map(s => s.brawlerId)
      : slots.filter(s => s.phase === 'pick' && s.team === 'A').map(s => s.brawlerId)
    const usedBrawlers = new Set(slots.map(s => s.brawlerId).filter(id => id !== null && id !== -1) as number[])
    const isFirstPickOverall = slots.filter(s => s.phase === 'pick' && s.brawlerId !== null).length === 0;

    if (isFirstPickOverall) {
      const topImpact = getImpactPicks(stats, allBrawlers, usedBrawlers, 20)
      return { 
        individuals: topImpact.map(i => ({ brawlerId: i.brawlerId, winProb: i.winRate })), 
        combinations: [],
        type: 'impact' 
      }
    }

    const isConsecutive = currentSlotIdx + 1 < slots.length && 
                        slots[currentSlotIdx + 1].team === currentSlot.team && 
                        slots[currentSlotIdx + 1].phase === 'pick';
    if (isConsecutive) {
      const combinations = getBestCombinations(ourTeam, enemyTeam, stats, weights, accuracy, allBrawlers, usedBrawlers, 15)
      const individuals = getBestPicks(ourTeam, enemyTeam, stats, weights, accuracy, allBrawlers, usedBrawlers, 15)
      return { individuals, combinations, type: 'standard' }
    } else {
      const individuals = getBestPicks(ourTeam, enemyTeam, stats, weights, accuracy, allBrawlers, usedBrawlers, 20)
      return { individuals, combinations: [], type: 'standard' }
    }
  }, [slots, stats, currentSlotIdx, weights, accuracy, allBrawlers])

  const usedBrawlers = new Set(slots.map(s => s.brawlerId).filter(Boolean) as number[])
  const filteredBrawlers = allBrawlers.filter(b => !usedBrawlers.has(b.id) && b.name.toLowerCase().includes(search.toLowerCase()))

  function pickBrawler(id: number | null) {
    if (currentSlotIdx < 0 || currentSlotIdx === null) return
    setSlots(prev => prev.map((s, i) => i === currentSlotIdx ? { ...s, brawlerId: id } : s))
    setSearch('')
    setSelectedSlotIdx(null)
  }

  function undoLast() {
    const lastFilled = [...slots].reverse().find(s => s.brawlerId !== null)
    if (!lastFilled) return
    const idx = slots.lastIndexOf(lastFilled as Slot)
    setSlots(prev => prev.map((s, i) => i === idx ? { ...s, brawlerId: null } : s))
  }

  function reset() {
    setSlots(INITIAL_SLOTS)
    setSearch('')
    setSelectedSlotIdx(null)
  }

  const banSlotsA = slots.filter(s => s.phase === 'ban' && s.team === 'A')
  const banSlotsB = slots.filter(s => s.phase === 'ban' && s.team === 'B')
  const pickSlotsA = slots.filter(s => s.phase === 'pick' && s.team === 'A')
  const pickSlotsB = slots.filter(s => s.phase === 'pick' && s.team === 'B')

  const teamColor = {
    A: 'from-blue-600/20 to-blue-800/10 border-blue-500/30',
    B: 'from-red-600/20 to-red-800/10 border-red-500/30',
  }

  function SlotCard({ slot, isActive, onClick }: { slot: Slot; isActive: boolean; onClick?: () => void }) {
    const brawler = slot.brawlerId && slot.brawlerId > 0 ? allBrawlers.find(b => b.id === slot.brawlerId) : null
    return (
      <div 
        onClick={onClick}
        className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 flex items-center justify-center overflow-hidden transition-all duration-200 ${onClick ? 'cursor-pointer' : ''}
        ${isActive ? 'border-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.6)] scale-110 z-10' : slot.brawlerId ? 'border-transparent' : 'border-gray-700/50 hover:border-gray-500'}
        ${slot.phase === 'ban' ? 'opacity-70 grayscale' : ''}
      `}>
        {slot.brawlerId && slot.brawlerId > 0 ? (
          <>
            <Image src={getBrawlerImageUrl(slot.brawlerId)} alt={brawler?.name || 'Brawler'} fill className="object-cover" onError={(e) => { (e.target as HTMLImageElement).src = '/brawlers/default.png' }} />
            {slot.phase === 'ban' && <div className="absolute inset-0 flex items-center justify-center bg-black/50"><X className="w-8 h-8 text-red-400 font-bold" /></div>}
          </>
        ) : slot.brawlerId === -1 ? (
          <div className="w-full h-full bg-gray-900 flex items-center justify-center opacity-40"><X className="w-6 h-6 text-gray-700" /></div>
        ) : (
          <div className="w-full h-full bg-gray-800/50 flex items-center justify-center"><span className="text-gray-600 text-xl">{slot.phase === 'ban' ? '🚫' : '?'}</span></div>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-screen p-4 max-w-6xl mx-auto">
      {/* Header & Control Bar */}
      <div className="mb-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-1">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">Draft</span>{' '}
              <span className="text-white">Simulator</span>
            </h1>
            <p className="text-gray-400 text-sm flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> Competitive analysis & win prediction
            </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center justify-between w-full gap-4">
          <div className="flex flex-wrap items-center gap-4 flex-1">
            <div className="w-72 min-w-[200px]">
              <MapSelector maps={availableMaps} selectedMap={selectedMap} onSelectMap={setSelectedMap} variant="compact" />
            </div>
            <div className="relative group">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="pl-9 pr-8 py-2 bg-gray-800 border border-gray-700/50 rounded-xl text-white text-sm outline-none focus:border-primary/50 transition-all appearance-none cursor-pointer hover:bg-gray-700/50">
                <option value="7">Last 7 Days</option>
                <option value="30">Last 30 Days</option>
                <option value="90">Last 90 Days</option>
                <option value="patch">Since Last Patch</option>
                <option value="custom">Custom Period</option>
                <option value="all">All Historique</option>
              </select>
            </div>
            {period === 'custom' && (
              <div className="flex items-center gap-2 animate-in fade-in slide-in-from-left-4">
                <input 
                  type="date" 
                  value={customStartDate} 
                  onChange={e => setCustomStartDate(e.target.value)}
                  className="px-3 py-2 bg-gray-800 border border-gray-700/50 rounded-xl text-white text-sm outline-none focus:border-primary/50"
                  title="Start Date"
                />
                <span className="text-gray-500">to</span>
                <input 
                  type="date" 
                  value={customEndDate} 
                  onChange={e => setCustomEndDate(e.target.value)}
                  className="px-3 py-2 bg-gray-800 border border-gray-700/50 rounded-xl text-white text-sm outline-none focus:border-primary/50"
                  title="End Date"
                />
              </div>
            )}
            <div className="relative group">
              <Target className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-secondary" />
              <select value={engineLevel} onChange={(e) => setEngineLevel(e.target.value as EngineLevel)} className="pl-9 pr-8 py-2 bg-gray-800 border border-gray-700/50 rounded-xl text-white text-sm outline-none focus:border-secondary/50 transition-all appearance-none cursor-pointer hover:bg-gray-700/50">
                <option value="flash">Flash Engine</option>
                <option value="mid">Mid Engine</option>
                <option value="advanced">Advanced Engine</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {currentSlot?.phase === 'pick' && (
              <button onClick={() => setShowBestPicks(!showBestPicks)} className={`px-3 py-1.5 h-9 rounded-xl border flex items-center gap-2 transition-all font-bold text-xs uppercase tracking-widest ${showBestPicks ? 'bg-primary/20 border-primary/50 text-primary shadow-[0_0_8px_rgba(var(--primary-color),0.4)]' : 'bg-gray-800 border-gray-700 text-gray-500 hover:text-white'}`}>
                {showBestPicks ? <Eye className="w-4 h-4" /> : <Loader2 className="w-3.5 h-3.5" />}
                RC
              </button>
            )}
            <button onClick={undoLast} title="Undo last pick" className="p-2 h-9 w-9 flex items-center justify-center rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-400 hover:text-white transition-all">↩</button>
            <button onClick={reset} className="px-3 py-1.5 h-9 rounded-xl bg-primary/10 hover:bg-primary/20 border border-primary/30 text-primary text-sm flex items-center gap-2 transition-all font-medium">
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStats ? 'animate-spin' : ''}`} /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Team A */}
        <div>
          <div className={`rounded-2xl border bg-gradient-to-b ${teamColor.A} p-5`}>
            <input value={teamAName} onChange={e => setTeamAName(e.target.value)} className="text-xl font-bold text-blue-300 bg-transparent border-b border-blue-500/30 mb-4 w-full outline-none focus:border-blue-400 pb-1" />
            <div className="mb-3">
              <div className="text-xs text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-1"><Shield className="w-3 h-3" /> Bans</div>
              <div className="flex gap-2 flex-wrap">
                {banSlotsA.map((slot, i) => {
                  const idx = slots.indexOf(slot);
                  return <SlotCard key={idx} slot={slot} isActive={currentSlotIdx === idx} onClick={() => setSelectedSlotIdx(idx === selectedSlotIdx ? null : idx)} />
                })}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-1"><Sword className="w-3 h-3" /> Picks</div>
              <div className="flex gap-2 flex-wrap">
                {pickSlotsA.map((slot, i) => {
                  const idx = slots.indexOf(slot);
                  return <SlotCard key={idx} slot={slot} isActive={currentSlotIdx === idx} onClick={() => setSelectedSlotIdx(idx === selectedSlotIdx ? null : idx)} />
                })}
              </div>
            </div>
          </div>
          
          {/* Team 1 Prediction Breakdown */}
          {prediction && (
            <div className={`mt-4 p-4 rounded-xl border ${teamColor.A} bg-black/20 space-y-3 animate-in fade-in slide-in-from-left-4`}>
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[10px] text-blue-400 font-bold uppercase tracking-widest">Win Rate</div>
                  <div className="text-3xl font-black text-white">{(prediction.team1Probability * 100).toFixed(0)}%</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <div className="text-[8px] text-gray-400 font-bold uppercase bg-gray-900/50 px-2 py-1 rounded-md border border-white/5 whitespace-nowrap">Score: {(prediction.confidence * 100).toFixed(0)}</div>
                  <div className="text-[8px] text-green-400/80 font-bold uppercase bg-green-500/10 px-2 py-0.5 rounded-md border border-green-500/20 whitespace-nowrap">Accuracy: {(accuracy * 100).toFixed(1)}%</div>
                </div>
              </div>
              {showBreakdown && (
                <div className="space-y-2 pt-2 border-t border-white/5">
                  {[
                    { label: 'Power', val: prediction.breakdown.team1.baseWR, scale: 1 },
                    { label: 'Synergy', val: prediction.breakdown.team1.synergy, scale: 2 },
                    { label: 'Matchup', val: prediction.breakdown.team1.matchup, scale: 2 }
                  ].map((stat, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="text-[8px] text-gray-500 uppercase w-12">{stat.label}</div>
                      <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 transition-all duration-1000" style={{ width: `${Math.max(5, (stat.val + (stat.label === 'Power' ? 0 : 0.1)) * (stat.label === 'Power' ? 100 : 200))}%` }} />
                      </div>
                      <div className="text-[10px] text-blue-300 font-bold w-6">{(stat.val * 10).toFixed(1)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Prediction Center */}
        <div className="flex flex-col items-center gap-6 py-4 order-last lg:order-none col-span-1">
          <div className="relative group w-full max-w-[240px] aspect-[4/5] rounded-3xl overflow-hidden border-2 border-white/5 bg-black/40 shadow-2xl">
            {selectedMap ? (
              <Image src={selectedMap.imageUrl || `/maps/${selectedMap.id}.png`} alt={selectedMap.name} fill className="object-cover opacity-60 group-hover:opacity-80 transition-opacity" />
            ) : (
              <div className="w-full h-full flex items-center justify-center italic text-gray-700 text-xs text-center p-4">Select map for context analysis</div>
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black via-transparent to-transparent" />
            <div className="absolute top-4 left-0 right-0 text-center px-2">
               <div className="text-[10px] text-primary font-black uppercase tracking-widest">{selectedMap?.mode}</div>
               <div className="text-lg font-black text-white">{selectedMap?.name}</div>
            </div>
          </div>

          {prediction && (
            <div className="w-full space-y-4">
              <div className="relative w-full h-4 rounded-full bg-gray-950 border border-white/5 overflow-hidden flex items-center shadow-2xl">
                <div className="h-full bg-blue-500 transition-all duration-1000 ease-out" style={{ width: `${prediction.team1Probability * 100}%` }} />
                <div className="flex-1 h-full bg-red-500 transition-all duration-1000 ease-out" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 bg-black border border-white/20 rounded text-[8px] font-black text-white/40 uppercase tracking-widest z-10">vs</div>
              </div>
              <button onClick={() => setShowBreakdown(!showBreakdown)} className="w-full flex items-center justify-center gap-2 text-[10px] text-gray-500 hover:text-primary transition-all hover:scale-105">
                <div className={`w-1.5 h-1.5 rounded-full ${isTraining ? 'bg-yellow-500 animate-ping' : 'bg-green-500'}`} />
                <span className="uppercase tracking-widest font-black">{showBreakdown ? 'Hide Stats' : 'Show Breakdown'}</span>
              </button>
            </div>
          )}
          {!prediction && (
            <div className="flex flex-col items-center gap-2 opacity-30 mt-8">
              <div className="text-4xl font-black text-gray-700 tracking-widest">VS</div>
              <ChevronRight className="w-6 h-6 text-gray-700 rotate-90 lg:rotate-0" />
            </div>
          )}
        </div>

        {/* Team B */}
        <div>
          <div className={`rounded-2xl border bg-gradient-to-b ${teamColor.B} p-5`}>
            <input value={teamBName} onChange={e => setTeamBName(e.target.value)} className="text-xl font-bold text-red-300 bg-transparent border-b border-red-500/30 mb-4 w-full outline-none focus:border-red-400 pb-1" />
            <div className="mb-3">
              <div className="text-xs text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-1"><Shield className="w-3 h-3" /> Bans</div>
              <div className="flex gap-2 flex-wrap">
                {banSlotsB.map((slot, i) => {
                  const idx = slots.indexOf(slot);
                  return <SlotCard key={idx} slot={slot} isActive={currentSlotIdx === idx} onClick={() => setSelectedSlotIdx(idx === selectedSlotIdx ? null : idx)} />
                })}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-1"><Sword className="w-3 h-3" /> Picks</div>
              <div className="flex gap-2 flex-wrap">
                {pickSlotsB.map((slot, i) => {
                  const idx = slots.indexOf(slot);
                  return <SlotCard key={idx} slot={slot} isActive={currentSlotIdx === idx} onClick={() => setSelectedSlotIdx(idx === selectedSlotIdx ? null : idx)} />
                })}
              </div>
            </div>
          </div>
          
          {/* Team 2 Prediction Breakdown */}
          {prediction && (
            <div className={`mt-4 p-4 rounded-xl border ${teamColor.B} bg-black/20 space-y-3 animate-in fade-in slide-in-from-right-4`}>
              <div className="flex items-end justify-between">
                <div className="flex flex-col items-start gap-1">
                  <div className="text-[8px] text-gray-400 font-bold uppercase bg-gray-900/50 px-2 py-1 rounded-md border border-white/5 whitespace-nowrap">Score: {(prediction.confidence * 100).toFixed(0)}</div>
                  <div className="text-[8px] text-green-400/80 font-bold uppercase bg-green-500/10 px-2 py-0.5 rounded-md border border-green-500/20 whitespace-nowrap">Accuracy: {(accuracy * 100).toFixed(1)}%</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-red-400 font-bold uppercase tracking-widest">Win Rate</div>
                  <div className="text-3xl font-black text-white">{(prediction.team2Probability * 100).toFixed(0)}%</div>
                </div>
              </div>
              {showBreakdown && (
                <div className="space-y-2 pt-2 border-t border-white/5">
                  {[
                    { label: 'Power', val: prediction.breakdown.team2.baseWR, scale: 1 },
                    { label: 'Synergy', val: prediction.breakdown.team2.synergy, scale: 2 },
                    { label: 'Matchup', val: prediction.breakdown.team2.matchup, scale: 2 }
                  ].map((stat, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="text-[10px] text-red-300 font-bold w-6">{(stat.val * 10).toFixed(1)}</div>
                      <div className="flex-1 h-1 bg-gray-800 rounded-full overflow-hidden">
                        <div className="h-full bg-red-500 transition-all duration-1000" style={{ width: `${Math.max(5, (stat.val + (stat.label === 'Power' ? 0 : 0.1)) * (stat.label === 'Power' ? 100 : 200))}%` }} />
                      </div>
                      <div className="text-[8px] text-gray-500 uppercase w-12 text-right">{stat.label}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Brawler Picker */}
      {!isDraftComplete && (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 relative overflow-hidden">
          {isLoadingStats && (
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] z-20 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                <p className="text-primary text-xs font-bold tracking-widest uppercase">Syncing Meta...</p>
              </div>
            </div>
          )}

          {showBestPicks && !isLoadingStats && (bestRecommendations.individuals.length > 0 || (bestRecommendations.combinations && bestRecommendations.combinations.length > 0)) && (
             <div className="mb-6 space-y-4">
                {bestRecommendations.combinations && bestRecommendations.combinations.length > 0 && (
                   <div className="p-4 rounded-2xl bg-gradient-to-br from-primary/10 to-secondary/10 border border-secondary/30 animate-in fade-in slide-in-from-top-2">
                      <div className="flex justify-between items-center mb-4">
                        <h3 className="text-[10px] font-black text-secondary uppercase tracking-[0.2em] flex items-center gap-2"><Sword className="w-4 h-4" /> Strong Pairs</h3>
                        <div className="text-[8px] font-bold text-gray-500 uppercase">Combo Synergy</div>
                      </div>
                      <div className="flex overflow-x-auto gap-4 pb-2">
                        {bestRecommendations.combinations.map((comb, i) => {
                          const b1 = allBrawlers.find(x => x.id === comb.ids[0])
                          const b2 = allBrawlers.find(x => x.id === comb.ids[1])
                          return (
                            <div key={i} className="flex-shrink-0 flex flex-col gap-2 p-3 w-40 rounded-xl bg-black/40 border border-white/5 group hover:border-secondary cursor-pointer" onClick={() => { pickBrawler(comb.ids[0]); setTimeout(()=>pickBrawler(comb.ids[1]), 50) }}>
                              <div className="flex -space-x-4">
                                <div className="relative w-12 h-12 rounded-xl overflow-hidden border-2 border-white/10 group-hover:border-secondary transition-all">
                                  <Image src={getBrawlerImageUrl(comb.ids[0])} alt={b1?.name||''} fill className="object-cover" onError={e=>(e.target as HTMLImageElement).src = '/brawlers/default.png'} />
                                </div>
                                <div className="relative w-12 h-12 rounded-xl overflow-hidden border-2 border-white/10 group-hover:border-secondary transition-all z-10">
                                  <Image src={getBrawlerImageUrl(comb.ids[1])} alt={b2?.name||''} fill className="object-cover" onError={e=>(e.target as HTMLImageElement).src = '/brawlers/default.png'} />
                                </div>
                              </div>
                              <div className="flex items-center justify-between"><span className="text-[8px] font-bold text-gray-400 truncate">{b1?.name} & {b2?.name}</span><span className="text-[10px] font-black text-secondary">{(comb.winProb * 100).toFixed(0)}%</span></div>
                            </div>
                          )
                        })}
                      </div>
                   </div>
                )}
                {bestRecommendations.individuals.length > 0 && (
                   <div className="p-4 rounded-2xl bg-black/40 border border-primary/20 animate-in fade-in slide-in-from-top-2">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-2"><Target className="w-4 h-4" /> Recommended Picks</h3>
                        <div className="text-[8px] font-bold text-gray-500 uppercase">{bestRecommendations.type === 'impact' ? 'Meta Impact' : 'Win Prob'}</div>
                      </div>
                      <div className="flex overflow-x-auto gap-4 pb-2">
                        {bestRecommendations.individuals.map(pick => {
                          const b = allBrawlers.find(x=>x.id===pick.brawlerId)
                          return (
                            <button key={pick.brawlerId} onClick={() => pickBrawler(pick.brawlerId)} className="group flex flex-col items-center gap-1.5 flex-shrink-0 w-12">
                               <div className="relative w-12 h-12 rounded-xl overflow-hidden border-2 border-primary/20 group-hover:border-primary group-hover:scale-110 transition-all">
                                 <Image src={getBrawlerImageUrl(pick.brawlerId)} alt={b?.name||''} fill className="object-cover" onError={e=>(e.target as HTMLImageElement).src = '/brawlers/default.png'} />
                                 <div className="absolute inset-x-0 bottom-0 bg-black/80 text-[8px] font-black text-primary text-center py-0.5">{(pick.winProb * 100).toFixed(0)}%</div>
                               </div>
                               <span className="text-[8px] font-bold text-gray-400 group-hover:text-white truncate w-full text-center">{b?.name}</span>
                            </button>
                          )
                        })}
                      </div>
                   </div>
                )}
             </div>
          )}
          
          <div className="flex items-center gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="text" placeholder="Search brawler..." value={search} onChange={e => setSearch(e.target.value)} className="w-full pl-9 pr-4 py-2.5 bg-gray-800 border border-gray-700 rounded-xl text-white outline-none focus:border-primary text-sm transition-all" autoFocus />
            </div>
            {currentSlot?.brawlerId && (
              <button 
                onClick={() => pickBrawler(null)} 
                className="px-4 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-xl text-sm font-medium transition-all flex items-center gap-2 flex-shrink-0"
              >
                <X className="w-4 h-4" /> Clear Slot
              </button>
            )}
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2 max-h-72 overflow-y-auto custom-scrollbar">
            {filteredBrawlers.map(b => (
              <button key={b.id} onClick={() => pickBrawler(b.id)} title={b.name} className="relative w-12 h-12 rounded-xl border-2 border-transparent hover:border-primary hover:scale-110 transition-all duration-150">
                <Image src={getBrawlerImageUrl(b.id)} alt={b.name} fill className="object-cover" onError={(e) => { (e.target as HTMLImageElement).src = '/brawlers/default.png' }} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// update v1.1
