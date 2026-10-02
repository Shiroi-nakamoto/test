'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import Image from 'next/image'
import {
    Map as MapIcon,
    ChevronDown,
    Search,
    Eye,
    EyeOff,
    Play,
    Settings2,

    Timer,
    Trophy,
    RotateCcw,
    CheckCircle2,
    XCircle
} from 'lucide-react'
import mappingData from '@/data/mapping.json'
import activeMapsData from '@/data/active_maps.json'

// Types
interface MapData {
    id: number
    name: string
    mode: string
    image_url?: string
}

type Difficulty = 'easy' | 'medium' | 'hard'
type GameStatus = 'idle' | 'playing' | 'completed'

const DIFFICULTY_SETTINGS = {
    easy: { time: 15, label: 'Easy' },
    medium: { time: 10, label: 'Medium' },
    hard: { time: 5, label: 'Hard' }
}

export default function GrillePage() {
    // State - App
    const [maps, setMaps] = useState<MapData[]>([])
    const [selectedMap, setSelectedMap] = useState<MapData | null>(null)
    const [showGrid, setShowGrid] = useState(true)
    const [difficulty, setDifficulty] = useState<Difficulty>('medium')
    const [searchQuery, setSearchQuery] = useState('')
    const [isMapSelectorOpen, setIsMapSelectorOpen] = useState(false)

    // State - Game
    const [gameStatus, setGameStatus] = useState<GameStatus>('idle')
    const [currentRound, setCurrentRound] = useState(0)
    const [score, setScore] = useState(0)
    const [timeLeft, setTimeLeft] = useState(0)
    const [targetZone, setTargetZone] = useState<string | null>(null)
    const [questionQueue, setQuestionQueue] = useState<string[]>([])
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error', message: string, zone?: string } | null>(null)

    const containerRef = useRef<HTMLDivElement>(null)

    // Load Maps — from static JSON (instant, no DB query)
    useEffect(() => {
        const mapsArray: MapData[] = activeMapsData.map(m => ({
            id: m.id,
            name: m.name,
            mode: m.mode,
            image_url: m.imageUrl
        }))
        setMaps(mapsArray)
        if (mapsArray.length > 0) setSelectedMap(mapsArray[0])
    }, [])

    const filteredMaps = maps.filter(m =>
        m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.mode.toLowerCase().includes(searchQuery.toLowerCase())
    )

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

        // Force hide grid during any mini-jeu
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
            setFeedback({ type: 'error', message: `Missed! It was ${targetZone}`, zone: targetZone || undefined })
        }

        // Wait a bit before next round to show feedback
        setTimeout(() => {
            nextRound()
        }, 1500)
    }

    // Timer
    useEffect(() => {
        if (gameStatus !== 'playing' || feedback) return

        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(timer)
                    setFeedback({ type: 'error', message: "Time's up!", zone: targetZone || undefined })
                    setTimeout(nextRound, 1500)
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
        const left = (rect.x1 / mapW) * 100
        const top = (rect.y1 / mapH) * 100
        const width = ((rect.x2 - rect.x1) / mapW) * 100
        const height = ((rect.y2 - rect.y1) / mapH) * 100

        return {
            left: `${left}%`,
            top: `${top}%`,
            width: `${width}%`,
            height: `${height}%`,
        }
    }

    return (
        <div className="flex flex-col h-[700px] xl:h-[705px] backdrop-blur-xl border border-primary/20 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-700 bg-[#0a0a0c]">
            <div className="flex flex-1 overflow-hidden">
                {/* Left Sidebar - Controls */}
                <div className="w-80 border-r border-primary/20 bg-[#0f1014] flex flex-col z-20 shadow-xl">
                    <div className="p-6 border-b border-primary/20 bg-gradient-to-b from-white/5 to-transparent">
                        <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-1">
                            MAP <span className="text-primary">GRIDS</span> <span className="text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full font-bold ml-3">BETA</span>
                        </h1>
                        <p className="text-xs text-gray-500 mt-2 font-medium leading-relaxed">
                            Learn the zones and grids of competitive maps.
                        </p>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-8">
                        {gameStatus === 'idle' ? (
                            <>
                                {/* Game Game Configuration */}
                                <div className="space-y-4">
                                    <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                        <Settings2 className="w-3 h-3" />
                                        Configuration
                                    </h2>

                                    <div className="space-y-3">
                                        <div className="space-y-1">
                                            <label className="text-xs text-gray-400 font-medium ml-1">Difficulty</label>
                                            <select
                                                className="w-full bg-[#18191e] border border-primary/20 rounded-xl px-4 py-3 text-sm text-gray-200 outline-none focus:border-primary/50 transition-all font-medium appearance-none"
                                                value={difficulty}
                                                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                                            >
                                                <option value="easy">Easy (15s)</option>
                                                <option value="medium">Medium (10s)</option>
                                                <option value="hard">Hard (5s - Blind)</option>
                                            </select>
                                        </div>

                                        <label className="flex items-center justify-between p-3 rounded-xl bg-[#18191e] border border-primary/20 cursor-pointer hover:border-white/30 transition-colors group">
                                            <span className="text-sm font-medium text-gray-300 group-hover:text-white transition-colors">Show grid</span>
                                            <div className={`w-10 h-5 rounded-full relative transition-colors duration-300 ${showGrid ? 'bg-primary' : 'bg-gray-700'}`}
                                                onClick={(e) => {
                                                    e.preventDefault()
                                                    setShowGrid(!showGrid)
                                                }}
                                            >
                                                <div className={`absolute top-1 w-3 h-3 rounded-full bg-white shadow-sm transition-transform duration-300 ${showGrid ? 'left-6' : 'left-1'}`} />
                                            </div>
                                        </label>
                                    </div>
                                </div>

                                {/* Start Button */}
                                <button
                                    onClick={startGame}
                                    disabled={!selectedMap}
                                    className="w-full py-4 bg-gradient-to-r from-primary to-secondary rounded-xl font-black text-[var(--color-on-primary)] shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 group disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Play className="w-5 h-5 fill-current" />
                                    START TRAINING
                                </button>

                                {/* Tips Box */}
                                <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20">
                                    <h3 className="text-blue-400 font-bold text-xs uppercase mb-2">Tip</h3>
                                    <p className="text-blue-200/80 text-xs leading-relaxed">
                                        Identify 10 random zones as quickly as possible to get the best score.
                                    </p>
                                </div>
                            </>
                        ) : gameStatus === 'playing' ? (
                            <div className="space-y-6">
                                {/* Game Info */}
                                <div className="p-4 rounded-xl bg-[#18191e] border border-primary/20 space-y-4">
                                    <div className="flex justify-between items-center text-sm font-medium text-gray-400 border-b border-white/5 pb-3">
                                        <span>Round</span>
                                        <span className="text-white">{currentRound} / 10</span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm font-medium text-gray-400">
                                        <span>Score</span>
                                        <span className="text-primary">{score}</span>
                                    </div>
                                </div>

                                {/* Target Zone Display */}
                                <div className="p-6 rounded-xl bg-gradient-to-br from-primary/20 to-secondary/20 border border-primary/50 text-center relative overflow-hidden">
                                    <div className="absolute inset-0 bg-[url('/assets/noise.png')] opacity-10 mix-blend-overlay"></div>
                                    <h3 className="text-xs font-bold text-gray-300 uppercase tracking-widest mb-1 relative z-10">FIND THE ZONE</h3>
                                    <div className="text-5xl font-black text-white tracking-tight relative z-10 drop-shadow-[0_0_15px_rgba(59,130,246,0.5)]">
                                        {targetZone}
                                    </div>
                                </div>

                                {/* Timer */}
                                <div className="space-y-2">
                                    <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-gray-400">
                                        <span>Time Remaining</span>
                                        <span className={`${timeLeft <= 3 ? 'text-red-500 animate-pulse' : 'text-primary'}`}>{timeLeft}s</span>
                                    </div>
                                    <div className="h-2 bg-[#18191e] rounded-full overflow-hidden">
                                        <div
                                            className={`h-full transition-all duration-1000 ease-linear ${timeLeft <= 3 ? 'bg-red-500' : 'bg-primary'}`}
                                            style={{ width: `${(timeLeft / DIFFICULTY_SETTINGS[difficulty].time) * 100}%` }}
                                        />
                                    </div>
                                </div>

                                <button
                                    onClick={() => setGameStatus('idle')}
                                    className="w-full py-3 bg-[#18191e] hover:bg-[#202229] border border-white/10 rounded-xl font-bold text-gray-400 hover:text-white transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider"
                                >
                                    Stop Game
                                </button>
                            </div>
                        ) : (
                            /* Completed State */
                            <div className="space-y-6 text-center animate-in fade-in slide-in-from-bottom-5 duration-500">
                                <div className="w-20 h-20 mx-auto bg-gradient-to-br from-yellow-400 to-orange-500 rounded-2xl flex items-center justify-center rotate-3 shadow-xl">
                                    <Trophy className="w-10 h-10 text-white" />
                                </div>

                                <div className="space-y-2">
                                    <h2 className="text-2xl font-black text-white">Game Over!</h2>
                                    <p className="text-gray-400 font-medium">
                                        You scored <strong className="text-primary text-lg">{score}/10</strong> in {DIFFICULTY_SETTINGS[difficulty].label} mode.
                                    </p>
                                </div>

                                <button
                                    onClick={startGame}
                                    className="w-full py-4 bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] rounded-xl font-bold shadow-lg shadow-primary/20 transition-all flex items-center justify-center gap-2"
                                >
                                    <RotateCcw className="w-5 h-5" />
                                    Play Again
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Main Area - Map & Grid */}
                <div className="flex-1 relative bg-transparent flex flex-col h-full overflow-hidden items-center justify-center">

                    {/* Top Bar - Map Selector (Only show when idle) */}
                    {gameStatus === 'idle' && (
                        <div className="absolute top-6 z-30 w-[400px]">
                            <div className="relative">
                                <button
                                    onClick={() => setIsMapSelectorOpen(!isMapSelectorOpen)}
                                    className="w-full h-12 bg-gray-900/90 backdrop-blur-xl border border-primary/20 rounded-xl px-4 flex items-center justify-between hover:bg-gray-800/90 hover:border-white/30 transition-all shadow-2xl group"
                                >
                                    <div className="flex items-center gap-3">
                                        {selectedMap ? (
                                            <>
                                                <div className="w-8 h-8 rounded-lg overflow-hidden border border-primary/20 relative bg-gray-800">
                                                    <Image
                                                        src={`https://cdn.brawlify.com/maps/regular/${selectedMap.id}.png`}
                                                        alt={selectedMap.name}
                                                        fill
                                                        className="object-cover"
                                                        onError={(e) => {
                                                            (e.target as HTMLImageElement).style.opacity = '0.5'
                                                        }}
                                                    />
                                                </div>
                                                <div className="text-left">
                                                    <div className="text-white font-bold text-sm leading-tight group-hover:text-primary transition-colors">
                                                        {selectedMap.name}
                                                    </div>
                                                    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                                        {selectedMap.mode}
                                                    </div>
                                                </div>
                                            </>
                                        ) : (
                                            <span className="text-gray-400 font-medium">Select a map...</span>
                                        )}
                                    </div>
                                    <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform duration-300 ${isMapSelectorOpen ? 'rotate-180' : ''}`} />
                                </button>

                                {/* Dropdown */}
                                {isMapSelectorOpen && (
                                    <div className="absolute top-full left-0 right-0 mt-2 bg-gray-900/95 backdrop-blur-xl border border-primary/20 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 max-h-[400px] flex flex-col z-50">
                                        <div className="p-2 border-b border-primary/20 sticky top-0 bg-gray-900/95 z-10">
                                            <div className="relative">
                                                <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-500" />
                                                <input
                                                    type="text"
                                                    placeholder="Search..."
                                                    value={searchQuery}
                                                    onChange={(e) => setSearchQuery(e.target.value)}
                                                    className="w-full bg-[#15161a] border border-primary/20 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/50 transition-colors"
                                                    autoFocus
                                                />
                                            </div>
                                        </div>
                                        <div className="overflow-y-auto flex-1 p-1">
                                            {filteredMaps.map((map) => (
                                                <button
                                                    key={map.id}
                                                    onClick={() => {
                                                        setSelectedMap(map)
                                                        setIsMapSelectorOpen(false)
                                                    }}
                                                    className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 transition-colors group text-left"
                                                >
                                                    <div className="w-10 h-10 rounded-lg overflow-hidden border border-primary/20 relative bg-gray-800 flex-shrink-0">
                                                        <Image
                                                            src={`https://cdn.brawlify.com/maps/regular/${map.id}.png`}
                                                            alt={map.name}
                                                            fill
                                                            className="object-cover"
                                                        />
                                                    </div>
                                                    <div>
                                                        <div className="text-gray-200 font-bold text-sm group-hover:text-white">
                                                            {map.name}
                                                        </div>
                                                        <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                                            {map.mode}
                                                        </div>
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Canvas Area */}
                    <div ref={containerRef} className="flex-1 flex items-center justify-center p-8 overflow-hidden select-none relative w-full">
                        {selectedMap ? (
                            // Aspect Ratio 690/1050
                            <div
                                style={{ aspectRatio: '690/1050' }}
                                className="relative h-full max-h-[92%] shadow-2xl shadow-black/50 rounded-lg overflow-hidden border border-primary/20 transition-all duration-500 bg-white"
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
                                    className={`absolute inset-0 z-10 transition-opacity duration-300 pointer-events-none ${showGrid ? 'opacity-100' : 'opacity-0'}`}
                                >
                                    <Image
                                        src="/assets/Grille.png"
                                        alt="Grid Overlay"
                                        fill
                                        className="object-fill"
                                    />
                                </div>

                                {/* Interactive Layers (Only when playing) */}
                                {gameStatus === 'playing' && (
                                    <div className="absolute inset-0 z-20">
                                        {Object.keys(mappingData.rectangles).map((zone) => (
                                            <div
                                                key={zone}
                                                style={getZoneStyle(zone)}
                                                onClick={() => handleZoneClick(zone)}
                                                className={`
                                                    absolute cursor-pointer transition-colors duration-200
                                                    ${feedback?.zone === zone && feedback.type === 'error' ? 'bg-red-500/50 border-2 border-red-500 animate-pulse' : ''}
                                                    ${feedback?.type === 'success' && zone === targetZone ? 'bg-green-500/50 border-2 border-green-500' : ''}
                                                    ${difficulty === 'easy' ? 'hover:bg-white/10' : ''}
                                                `}
                                            />
                                        ))}
                                    </div>
                                )}

                                {/* Mode Hard Screen (Blind Mode) */}
                                {difficulty === 'hard' && gameStatus !== 'idle' && (
                                    <div className="absolute inset-0 bg-black/90 z-[5] pointer-events-none flex items-center justify-center">
                                    </div>
                                )}

                                {/* Feedback Overlay */}
                                {feedback && (
                                    <div className={`
                                        absolute inset-0 flex items-center justify-center z-50 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200
                                    `}>
                                        <div className={`
                                            transform scale-150 font-black text-4xl tracking-tighter drop-shadow-2xl
                                            ${feedback.type === 'success' ? 'text-green-400' : 'text-red-400'}
                                        `}>
                                            {feedback.type === 'success' ? (
                                                <div className="flex flex-col items-center gap-2">
                                                    <CheckCircle2 className="w-16 h-16" />
                                                    <span>CORRECT!</span>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col items-center gap-2">
                                                    <XCircle className="w-16 h-16" />
                                                    <div className="flex flex-col items-center">
                                                        <span>TOO BAD</span>
                                                        <span className="text-xl text-white mt-1 font-medium">{feedback.message}</span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                            </div>
                        ) : (
                            <div className="text-center space-y-4 opacity-50">
                                <MapIcon className="w-16 h-16 text-gray-600 mx-auto" />
                                <p className="text-gray-400 font-medium text-lg">Select a map to start</p>
                            </div>
                        )}
                        {/* Eye toggle (bottom-right, outside of map) */}
                        {gameStatus !== 'playing' && selectedMap && (
                            <button
                                onClick={(e) => { e.stopPropagation(); setShowGrid(!showGrid) }}
                                className="absolute bottom-6 right-6 z-40 p-2 bg-black/50 hover:bg-black/60 rounded-full backdrop-blur-md flex items-center justify-center"
                                title={showGrid ? 'Hide grid' : 'Show grid'}
                            >
                                {showGrid ? <EyeOff className="w-5 h-5 text-white" /> : <Eye className="w-5 h-5 text-white" />}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

// update v1.1
