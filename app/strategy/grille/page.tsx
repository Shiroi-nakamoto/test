'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { useTranslation } from '@/lib/i18n'
import Image from 'next/image'
import {
    Map as MapIcon,
    ChevronDown,
    Search,
    Eye,
    EyeOff,
    Play,
    SlidersHorizontal,
    Trophy,
    RotateCcw,
    CheckCircle2,
    XCircle,
    Check,
    Square as StopIcon
} from 'lucide-react'
import mappingData from '@/data/mapping.json'
import activeMapsData from '@/data/active_maps.json'
import { useAnalyticsFilters } from '@/context/AnalyticsContext'

interface MapData {
    id: number
    name: string
    mode: string
    image_url?: string
}

type Difficulty = 'easy' | 'medium' | 'hard'
type GameStatus = 'idle' | 'playing' | 'completed'

const DIFFICULTY_SETTINGS: Record<Difficulty, { time: number; label: string; short: string }> = {
    easy: { time: 15, label: 'Easy (15s)', short: '15s' },
    medium: { time: 10, label: 'Medium (10s)', short: '10s' },
    hard: { time: 5, label: 'Hard (5s Blind)', short: '5s' }
}

export default function GrillePage() {
    const { t, L } = useTranslation()
    const { hiddenMaps } = useAnalyticsFilters()

    // App State
    const [maps, setMaps] = useState<MapData[]>([])
    const [selectedMap, setSelectedMap] = useState<MapData | null>(null)
    const [showGrid, setShowGrid] = useState(true)
    const [difficulty, setDifficulty] = useState<Difficulty>('medium')
    const [searchQuery, setSearchQuery] = useState('')
    const [isMapSelectorOpen, setIsMapSelectorOpen] = useState(false)

    // Game State
    const [gameStatus, setGameStatus] = useState<GameStatus>('idle')
    const [currentRound, setCurrentRound] = useState(0)
    const [score, setScore] = useState(0)
    const [timeLeft, setTimeLeft] = useState(0)
    const [targetZone, setTargetZone] = useState<string | null>(null)
    const [questionQueue, setQuestionQueue] = useState<string[]>([])
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string; zone?: string } | null>(null)

    const dropdownRef = useRef<HTMLDivElement>(null)

    // Load Maps from static JSON
    useEffect(() => {
        const mapsArray: MapData[] = activeMapsData.map(m => ({
            id: m.id,
            name: m.name,
            mode: m.mode,
            image_url: m.imageUrl
        }))
        setMaps(mapsArray)
        if (mapsArray.length > 0) {
            const visible = mapsArray.filter(m => !hiddenMaps.includes(m.id.toString()))
            setSelectedMap(visible[0] || mapsArray[0])
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Visible maps according to Settings (Comp filter)
    const visibleMaps = useMemo(() => {
        const list = maps.filter(m => !hiddenMaps.includes(m.id.toString()))
        return list.length > 0 ? list : maps
    }, [maps, hiddenMaps])

    // If current selected map is hidden by Settings once loaded, switch to first visible map
    useEffect(() => {
        if (
            selectedMap &&
            visibleMaps.length > 0 &&
            hiddenMaps.includes(selectedMap.id.toString())
        ) {
            setSelectedMap(visibleMaps[0])
        }
    }, [hiddenMaps, visibleMaps, selectedMap])

    // Close map dropdown on outside click
    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsMapSelectorOpen(false)
                setSearchQuery('')
            }
        }
        if (isMapSelectorOpen) {
            document.addEventListener('mousedown', handleClickOutside)
        }
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [isMapSelectorOpen])

    const filteredMaps = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return visibleMaps
        return visibleMaps.filter(
            m => m.name.toLowerCase().includes(q) || m.mode.toLowerCase().includes(q)
        )
    }, [visibleMaps, searchQuery])

    // Game Logic
    const startGame = () => {
        if (!selectedMap) return

        const zones = Object.keys(mappingData.rectangles)
        const shuffled = [...zones].sort(() => 0.5 - Math.random())
        const selectedQuestions = shuffled.slice(0, 10)

        setQuestionQueue(selectedQuestions)
        setScore(0)
        setCurrentRound(1)
        setGameStatus('playing')
        setTargetZone(selectedQuestions[0])
        setTimeLeft(DIFFICULTY_SETTINGS[difficulty].time)
        setFeedback(null)
        setShowGrid(false)
    }

    const nextRound = () => {
        if (currentRound >= 10) {
            setGameStatus('completed')
            return
        }

        const nextRnd = currentRound + 1
        setCurrentRound(nextRnd)
        setTargetZone(questionQueue[nextRnd - 1])
        setTimeLeft(DIFFICULTY_SETTINGS[difficulty].time)
        setFeedback(null)
    }

    const handleZoneClick = (clickedZone: string) => {
        if (gameStatus !== 'playing' || feedback) return

        const isCorrect = clickedZone === targetZone

        if (isCorrect) {
            setScore(prev => prev + 1)
            setFeedback({ type: 'success', message: 'Correct!' })
        } else {
            setFeedback({
                type: 'error',
                message: `It was ${targetZone}`,
                zone: targetZone || undefined
            })
        }

        setTimeout(() => {
            nextRound()
        }, 1400)
    }

    // Timer
    useEffect(() => {
        if (gameStatus !== 'playing' || feedback) return

        const timer = setInterval(() => {
            setTimeLeft(prev => {
                if (prev <= 1) {
                    clearInterval(timer)
                    setFeedback({
                        type: 'error',
                        message: `Time's up (${targetZone})`,
                        zone: targetZone || undefined
                    })
                    setTimeout(nextRound, 1400)
                    return 0
                }
                return prev - 1
            })
        }, 1000)

        return () => clearInterval(timer)
    }, [gameStatus, feedback, targetZone, difficulty])

    // Render Helpers
    const getZoneStyle = (zoneKey: string) => {
        const rect = mappingData.rectangles[zoneKey as keyof typeof mappingData.rectangles]
        if (!rect) return {}

        const { width: mapW, height: mapH } = mappingData.image
        return {
            left: `${(rect.x1 / mapW) * 100}%`,
            top: `${(rect.y1 / mapH) * 100}%`,
            width: `${((rect.x2 - rect.x1) / mapW) * 100}%`,
            height: `${((rect.y2 - rect.y1) / mapH) * 100}%`
        }
    }

    return (
        <div className="w-full space-y-4 animate-in fade-in duration-500">
            {/* ============================================================ */}
            {/* 1. HEADER (UNIFIED DASHBOARD STYLE)                          */}
            {/* ============================================================ */}
            <div>
                <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
                    <span className="text-primary">{t('strategy.gridsTitle')}</span> {t('strategy.gridsTitleSuffix')}
                </h1>
            </div>

            {/* ============================================================ */}
            {/* 2. MAIN WORKSPACE: CONTROLS (LEFT) | MAP GRID (RIGHT)        */}
            {/* ============================================================ */}
            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] xl:grid-cols-[400px_1fr] gap-5 lg:h-[calc(100vh-148px)] lg:min-h-[620px]">
                {/* LEFT COLUMN: CONTROLS */}
                <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-5 shadow-xl flex flex-col gap-5 overflow-y-auto custom-scrollbar">
                    <div className="border-b border-white/10 pb-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <SlidersHorizontal className="w-4 h-4 text-white/70" />
                            <span className="text-xs font-black uppercase tracking-wider text-white">
                                {t('strategy.configuration')}
                            </span>
                        </div>
                    </div>

                    {gameStatus === 'idle' ? (
                        <div className="space-y-4 flex-1 flex flex-col">
                            {/* Map Selector */}
                            <div className="space-y-1.5" ref={dropdownRef}>
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                                    {t('common.map')}
                                </span>
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => setIsMapSelectorOpen(!isMapSelectorOpen)}
                                        className="w-full h-11 bg-black/40 border border-white/10 hover:border-white/20 rounded-xl px-3 flex items-center justify-between transition-all"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            {selectedMap ? (
                                                <>
                                                    <div className="w-7 h-7 rounded-lg overflow-hidden border border-white/10 relative bg-black shrink-0">
                                                        <img
                                                            src={selectedMap.image_url || `/maps/${selectedMap.id}.png`}
                                                            alt={selectedMap.name}
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                (e.target as HTMLImageElement).src = `https://cdn.brawlify.com/maps/regular/${selectedMap.id}.png`
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="text-left min-w-0">
                                                        <div className="text-white font-bold text-xs truncate">
                                                            {selectedMap.name}
                                                        </div>
                                                        <div className="text-[9px] font-black text-primary uppercase tracking-wider">
                                                            {selectedMap.mode}
                                                        </div>
                                                    </div>
                                                </>
                                            ) : (
                                                <span className="text-gray-400 text-xs font-bold">
                                                    Select a map...
                                                </span>
                                            )}
                                        </div>
                                        <ChevronDown
                                            className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${
                                                isMapSelectorOpen ? 'rotate-180' : ''
                                            }`}
                                        />
                                    </button>

                                    {isMapSelectorOpen && (
                                        <div className="absolute top-full left-0 right-0 mt-1.5 bg-[#0d1117] border border-white/10 rounded-xl shadow-2xl overflow-hidden max-h-[300px] flex flex-col z-50">
                                            <div className="p-2 border-b border-white/10 bg-gray-900/90 flex items-center gap-1.5">
                                                <Search className="w-3.5 h-3.5 text-gray-400 ml-1 shrink-0" />
                                                <input
                                                    type="text"
                                                    placeholder={t('common.searchMaps')}
                                                    value={searchQuery}
                                                    onChange={(e) => setSearchQuery(e.target.value)}
                                                    className="w-full bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
                                                    autoFocus
                                                />
                                            </div>
                                            <div className="overflow-y-auto flex-1 p-1 space-y-0.5 custom-scrollbar">
                                                {filteredMaps.map(map => {
                                                    const isSelected = selectedMap?.id === map.id
                                                    return (
                                                        <button
                                                            key={map.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedMap(map)
                                                                setIsMapSelectorOpen(false)
                                                                setSearchQuery('')
                                                            }}
                                                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                                                isSelected
                                                                    ? 'bg-primary/20 text-primary border border-primary/30'
                                                                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <div className="w-6 h-6 rounded overflow-hidden border border-white/10 bg-black shrink-0">
                                                                    <img
                                                                        src={map.image_url || `/maps/${map.id}.png`}
                                                                        alt={map.name}
                                                                        className="w-full h-full object-cover"
                                                                        onError={(e) => {
                                                                            (e.target as HTMLImageElement).src = `https://cdn.brawlify.com/maps/regular/${map.id}.png`
                                                                        }}
                                                                    />
                                                                </div>
                                                                <span className="truncate">{map.name}</span>
                                                                <span className="text-[9px] text-gray-500 uppercase shrink-0">
                                                                    ({map.mode})
                                                                </span>
                                                            </div>
                                                            {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Difficulty */}
                            <div className="space-y-1.5">
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                                    {L('Difficulty', '難易度')}
                                </span>
                                <div className="flex rounded-xl p-1 border border-white/10 shadow-inner bg-black/40 gap-1">
                                    {(['easy', 'medium', 'hard'] as Difficulty[]).map(diff => (
                                        <button
                                            key={diff}
                                            type="button"
                                            onClick={() => setDifficulty(diff)}
                                            className={`flex-1 py-2 text-[10px] font-black uppercase rounded-lg transition-all ${
                                                difficulty === diff
                                                    ? 'bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] shadow-lg shadow-primary/20 border border-[var(--filter-active-border)]'
                                                    : 'text-gray-400 hover:text-white'
                                            }`}
                                        >
                                            {diff === 'easy' ? L('easy', '初級') : diff === 'medium' ? L('medium', '中級') : L('hard', '上級')} ({DIFFICULTY_SETTINGS[diff].short})
                                        </button>
                                    ))}
                                </div>
                                {difficulty === 'hard' && (
                                    <p className="text-[10px] text-gray-500 font-bold">
                                        {L('Blind mode: map is hidden during the round', 'ブラインドモード：ラウンド中はマップが非表示になります')}
                                    </p>
                                )}
                            </div>

                            {/* Show Grid Toggle */}
                            <div className="space-y-1.5">
                                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">
                                    {L('Grid Overlay', 'グリッド表示')}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowGrid(!showGrid)}
                                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 hover:border-white/20 transition-all"
                                >
                                    <span className="text-xs font-bold text-gray-300">
                                        {L('Show grid overlay', 'グリッド線を表示')}
                                    </span>
                                    <div
                                        className={`w-10 h-5 rounded-full relative transition-colors ${
                                            showGrid ? 'bg-primary' : 'bg-gray-700'
                                        }`}
                                    >
                                        <div
                                            className={`absolute top-1 w-3 h-3 rounded-full bg-white shadow-sm transition-transform ${
                                                showGrid ? 'left-6' : 'left-1'
                                            }`}
                                        />
                                    </div>
                                </button>
                            </div>

                            {/* Start Button */}
                            <div className="pt-2">
                                <button
                                    type="button"
                                    onClick={startGame}
                                    disabled={!selectedMap}
                                    className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] font-black text-xs uppercase tracking-wider shadow-lg shadow-primary/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Play className="w-4 h-4 fill-current" />
                                    {L('Start Training', 'トレーニング開始')}
                                </button>
                            </div>
                        </div>
                    ) : gameStatus === 'playing' ? (
                        <div className="space-y-4">
                            {/* Round & Score */}
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="bg-black/40 border border-white/10 rounded-xl p-3 text-center">
                                    <div className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                                        {L('Round', 'ラウンド')}
                                    </div>
                                    <div className="text-lg font-black text-white mt-0.5">
                                        {currentRound} / 10
                                    </div>
                                </div>
                                <div className="bg-black/40 border border-white/10 rounded-xl p-3 text-center">
                                    <div className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                                        {L('Score', 'スコア')}
                                    </div>
                                    <div className="text-lg font-black text-primary mt-0.5">
                                        {score}
                                    </div>
                                </div>
                            </div>

                            {/* Target Zone */}
                            <div className="p-6 rounded-xl bg-black/50 border border-primary/40 text-center shadow-inner">
                                <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                                    {L('Find Zone', '対象ゾーン')}
                                </div>
                                <div className="text-5xl font-black text-white tracking-tight">
                                    {targetZone}
                                </div>
                            </div>

                            {/* Timer */}
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-[10px] font-black uppercase tracking-wider text-gray-400">
                                    <span>{L('Time Left', '残り時間')}</span>
                                    <span className={timeLeft <= 3 ? 'text-red-400 animate-pulse' : 'text-primary'}>
                                        {timeLeft}s
                                    </span>
                                </div>
                                <div className="h-2 bg-black/50 border border-white/10 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-1000 ease-linear ${
                                            timeLeft <= 3 ? 'bg-red-500' : 'bg-primary'
                                        }`}
                                        style={{
                                            width: `${(timeLeft / DIFFICULTY_SETTINGS[difficulty].time) * 100}%`
                                        }}
                                    />
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setGameStatus('idle')}
                                className="w-full h-10 bg-black/40 hover:bg-white/10 border border-white/10 rounded-xl font-black text-gray-300 hover:text-white transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider"
                            >
                                <StopIcon className="w-3.5 h-3.5" />
                                {L('Stop Game', '終了する')}
                            </button>
                        </div>
                    ) : (
                        /* Completed State */
                        <div className="space-y-5 text-center py-4">
                            <div className="w-16 h-16 mx-auto bg-primary/15 border border-primary/40 rounded-2xl flex items-center justify-center">
                                <Trophy className="w-8 h-8 text-primary" />
                            </div>

                            <div className="space-y-1">
                                <h2 className="text-xl font-black text-white uppercase tracking-tight">
                                    {L('Training Complete', 'トレーニング完了')}
                                </h2>
                                <p className="text-xs text-gray-400 font-bold">
                                    {L('Score:', 'スコア:')}{' '}
                                    <strong className="text-primary text-base">{score} / 10</strong> ({difficulty.toUpperCase()})
                                </p>
                            </div>

                            <div className="space-y-2">
                                <button
                                    type="button"
                                    onClick={startGame}
                                    className="w-full h-11 bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-primary/20 transition-all flex items-center justify-center gap-2"
                                >
                                    <RotateCcw className="w-4 h-4" />
                                    Play Again
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setGameStatus('idle')}
                                    className="w-full h-10 bg-black/40 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white rounded-xl font-black text-xs uppercase tracking-wider transition-all"
                                >
                                    Back to Setup
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* RIGHT COLUMN: MAP & GRID CANVAS */}
                <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-4 shadow-xl flex flex-col min-h-[540px] lg:min-h-0 overflow-hidden">
                    {/* Top Map Bar */}
                    {selectedMap && (
                        <div className="px-3.5 py-2 mb-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between shrink-0">
                            <div className="flex items-baseline gap-2.5 min-w-0">
                                <h2 className="text-sm font-black text-white uppercase tracking-wider truncate">
                                    {selectedMap.name}
                                </h2>
                                <span className="text-[10px] text-primary font-black uppercase tracking-widest shrink-0">
                                    {selectedMap.mode}
                                </span>
                            </div>

                            {gameStatus !== 'playing' && (
                                <button
                                    type="button"
                                    onClick={() => setShowGrid(!showGrid)}
                                    className="px-2.5 py-1 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase tracking-wider text-gray-300 hover:text-white transition-all flex items-center gap-1.5"
                                    title={showGrid ? 'Hide grid' : 'Show grid'}
                                >
                                    {showGrid ? (
                                        <>
                                            <EyeOff className="w-3.5 h-3.5 text-primary" />
                                            <span>Hide Grid</span>
                                        </>
                                    ) : (
                                        <>
                                            <Eye className="w-3.5 h-3.5 text-primary" />
                                            <span>Show Grid</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    )}

                    {/* Map Viewport */}
                    <div className="flex-1 min-h-0 flex items-center justify-center p-2 overflow-hidden select-none relative w-full bg-black/30 rounded-xl border border-white/5">
                        {selectedMap ? (
                            <div
                                style={{ aspectRatio: '690/1050' }}
                                className="relative h-full max-h-full shadow-2xl shadow-black/60 rounded-lg overflow-hidden border border-white/15 bg-black"
                            >
                                {/* Map Image */}
                                <Image
                                    src={`https://cdn.brawlify.com/maps/regular/${selectedMap.id}.png`}
                                    alt={selectedMap.name}
                                    fill
                                    className="object-fill pointer-events-none"
                                    priority
                                />

                                {/* Grid Overlay */}
                                <div
                                    className={`absolute inset-0 z-10 transition-opacity duration-300 pointer-events-none ${
                                        showGrid ? 'opacity-100' : 'opacity-0'
                                    }`}
                                >
                                    <Image
                                        src="/assets/Grille.png"
                                        alt="Grid Overlay"
                                        fill
                                        className="object-fill"
                                    />
                                </div>

                                {/* Interactive Click Zones */}
                                {gameStatus === 'playing' && (
                                    <div className="absolute inset-0 z-20">
                                        {Object.keys(mappingData.rectangles).map(zone => (
                                            <div
                                                key={zone}
                                                style={getZoneStyle(zone)}
                                                onClick={() => handleZoneClick(zone)}
                                                className={`absolute cursor-pointer transition-colors duration-200 ${
                                                    feedback?.zone === zone && feedback.type === 'error'
                                                        ? 'bg-red-500/50 border-2 border-red-500 animate-pulse'
                                                        : ''
                                                } ${
                                                    feedback?.type === 'success' && zone === targetZone
                                                        ? 'bg-emerald-500/50 border-2 border-emerald-400'
                                                        : ''
                                                } ${difficulty === 'easy' ? 'hover:bg-white/10' : ''}`}
                                            />
                                        ))}
                                    </div>
                                )}

                                {/* Blind Mode Overlay (Hard) */}
                                {difficulty === 'hard' && gameStatus !== 'idle' && (
                                    <div className="absolute inset-0 bg-black/90 z-[5] pointer-events-none" />
                                )}

                                {/* Feedback Overlay */}
                                {feedback && (
                                    <div className="absolute inset-0 flex items-center justify-center z-50 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150">
                                        <div
                                            className={`font-black text-3xl tracking-tight drop-shadow-2xl text-center ${
                                                feedback.type === 'success'
                                                    ? 'text-emerald-400'
                                                    : 'text-red-400'
                                            }`}
                                        >
                                            {feedback.type === 'success' ? (
                                                <div className="flex flex-col items-center gap-1.5">
                                                    <CheckCircle2 className="w-12 h-12" />
                                                    <span>CORRECT</span>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col items-center gap-1.5">
                                                    <XCircle className="w-12 h-12" />
                                                    <span>MISSED</span>
                                                    <span className="text-sm text-white font-bold">
                                                        {feedback.message}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-center space-y-2 text-gray-500">
                                <MapIcon className="w-10 h-10 mx-auto opacity-30" />
                                <p className="text-xs font-bold uppercase tracking-wider">
                                    Select a map to start
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
