'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase, supabaseOld } from '@/lib/supabaseClient'
import {
    Database, RefreshCw, Search, ArrowUpDown, Pencil, X, Save,
    AlertCircle, Loader2, Filter, ChevronDown,
    FileSpreadsheet, Bot, ShieldAlert, Calendar, Users,
    LayoutGrid, List
} from 'lucide-react'
import { getAllBrawlers } from '@/lib/brawlers'
import { getAllTeams, type Team } from '@/lib/teams'
import { getAvailableMaps } from '@/lib/analytics/calculations'
import { useAnalyticsFilters } from '@/context/AnalyticsContext'
import type { SimpleBrawler } from '@/components/analytics/BrawlerSelector'
import { useAuth } from '@/context/AuthProvider'
import type { Map as MapType } from '@/types/brawlers'

// Sources de données disponibles (Tables)
const DATA_SOURCES = [
    { id: 'matches', label: 'Matchs', icon: FileSpreadsheet },
    { id: 'teams', label: 'Teams', icon: Users },
    { id: 'brawlers', label: 'Brawlers Data', icon: Database }
]

// Base de données (pour affichage du titre/icône uniquement)
const DB_INFO: Record<string, { label: string, icon: any, description: string }> = {
    'standard': { label: 'Full Games', icon: Database, description: 'Standard raw system data.' },
    'bans': { label: 'Bans Data', icon: ShieldAlert, description: 'Ban statistics and data.' },
    'ai': { label: 'AI Data', icon: Bot, description: 'AI generated and analyzed data.' }
}

// Options de période pour filtrer db1
const PERIOD_OPTIONS = [
    { value: 'all', label: 'All data' },
    { value: '7', label: 'Last 7 days' },
    { value: '30', label: 'Last 30 days' },
    { value: '90', label: 'Last 90 days' },
    { value: 'custom', label: 'Custom period' }
]

const PAGE_SIZE = 20

// Internal SearchableSelect Component
interface SearchableSelectProps {
    options: { id: string | number; name: string; icon?: string }[];
    selectedIds: (string | number)[];
    onSelect: (ids: (string | number)[]) => void;
    multiple?: boolean;
    placeholder?: string;
    label?: string;
}

function SearchableSelect({ options, selectedIds, onSelect, multiple, placeholder, label }: SearchableSelectProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filteredOptions = options.filter(opt =>
        opt.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const toggleOption = (id: string | number) => {
        if (multiple) {
            const next = selectedIds.includes(id)
                ? selectedIds.filter(i => i !== id)
                : [...selectedIds, id];
            onSelect(next);
        } else {
            onSelect([id]);
            setIsOpen(false);
        }
    };

    const selectedOptions = options.filter(opt => selectedIds.includes(opt.id));

    return (
        <div className="relative flex items-center gap-2" ref={containerRef}>
            {label && <label className="text-xs text-gray-500">{label}</label>}
            <div className="relative">
                <button
                    onClick={() => setIsOpen(!isOpen)}
                    className="flex items-center justify-between min-w-[200px] max-w-[300px] bg-gray-800/50 border border-gray-700/50 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-primary/50 transition-all hover:bg-gray-800/70"
                >
                    <div className="flex flex-wrap gap-1 items-center truncate">
                        {selectedOptions.length > 0 ? (
                            selectedOptions.map(opt => (
                                <span key={opt.id} className="bg-primary/20 text-primary px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    {opt.name}
                                </span>
                            ))
                        ) : (
                            <span className="text-gray-500">{placeholder}</span>
                        )}
                    </div>
                    <ChevronDown className={`w-4 h-4 ml-2 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1 z-[100] bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-2 border-b border-gray-800 relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                            <input
                                autoFocus
                                type="text"
                                placeholder="Search..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-gray-800/50 border border-gray-700/50 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-primary/40"
                            />
                        </div>
                        <div className="max-h-60 overflow-y-auto custom-scrollbar p-1">
                            {filteredOptions.length === 0 ? (
                                <div className="p-3 text-center text-xs text-gray-500 italic">No results</div>
                            ) : (
                                filteredOptions.map(opt => (
                                    <button
                                        key={opt.id}
                                        onClick={() => toggleOption(opt.id)}
                                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-colors text-left ${selectedIds.includes(opt.id)
                                            ? 'bg-primary/20 text-primary font-bold'
                                            : 'text-gray-300 hover:bg-gray-800'
                                            }`}
                                    >
                                        {opt.icon && (
                                            <div className="w-5 h-5 rounded overflow-hidden flex-shrink-0 bg-black/40">
                                                <img src={opt.icon} className="w-full h-full object-contain" alt="" />
                                            </div>
                                        )}
                                        <span className="truncate">{opt.name}</span>
                                    </button>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

interface DataExplorerProps {
    initialDb: 'standard' | 'bans' | 'ai'
}

export default function DataExplorer({ initialDb }: DataExplorerProps) {
    // Get shared context for filters (to sync from Brawler Analytics)
    const analyticsFilters = useAnalyticsFilters()
    const { accessLevel } = useAuth()
    const isAdmin = accessLevel === 3
    const isLevel2 = accessLevel === 2

    // Selection State (DB is fixed by prop now)
    const selectedDb = initialDb
    const [selectedSource, setSelectedSource] = useState(DATA_SOURCES[0].id)

    // Brawlers, Teams and Maps list
    const [brawlers, setBrawlers] = useState<SimpleBrawler[]>([])
    const [teams, setTeams] = useState<Team[]>([])
    const [maps, setMaps] = useState<MapType[]>([])

    // Local filter state
    const [localBrawlers, setLocalBrawlers] = useState<SimpleBrawler[]>([])
    const [localTeam, setLocalTeam] = useState<Team | null>(null)
    const [localMap, setLocalMap] = useState<{ id: number; name: string; mode: string } | null>(null)
    const [localPeriodMode, setLocalPeriodMode] = useState<'all' | 'days' | 'custom'>('all')
    const [localSelectedPeriod, setLocalSelectedPeriod] = useState<number | undefined>(undefined)
    const [localStartDate, setLocalStartDate] = useState<string>('')
    const [localEndDate, setLocalEndDate] = useState<string>('')
    const [isSynced, setIsSynced] = useState(false)
    const [simplifiedMode, setSimplifiedMode] = useState(true)

    // Data State
    const [data, setData] = useState<any[]>([])
    const [loading, setLoading] = useState(false)
    const [page, setPage] = useState(0)
    const [hasMore, setHasMore] = useState(true)
    const [error, setError] = useState<string | null>(null)

    // Filter & Sort State
    const [filterText, setFilterText] = useState('')
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null)

    // Edit State
    const [editingRow, setEditingRow] = useState<any | null>(null)
    const [isEditModalOpen, setIsEditModalOpen] = useState(false)
    const [updateLoading, setUpdateLoading] = useState(false)

    // Refs
    const tableContainerRef = useRef<HTMLDivElement>(null)

    // Check if we're in db1 mode (Matches or Brawlers + Standard)
    const isDb1Mode = (selectedSource === 'brawlers' || selectedSource === 'matches' || selectedSource === 'teams') && selectedDb === 'standard'

    // Load data on mount
    useEffect(() => {
        const brawlersData = getAllBrawlers()
        setBrawlers(brawlersData)

        const teamsData = getAllTeams()
        setTeams(teamsData)

        if (brawlersData.length > 0 && localBrawlers.length === 0) {
            setLocalBrawlers([brawlersData[0]])
        }

        // Load maps using the optimized helper
        const loadMaps = async () => {
            const mapsData = await getAvailableMaps()
            if (mapsData) {
                setMaps(mapsData)
            }
        }
        loadMaps()
    }, [])

    // Force simplified mode for Level 2 or Bans Data
    useEffect(() => {
        if (isLevel2 || selectedDb === 'bans') {
            setSimplifiedMode(true)
        }
    }, [isLevel2, selectedDb])

    // Sync function - copies filters from Analytics context
    const syncFromAnalytics = () => {
        if (analyticsFilters.selectedBrawlers && analyticsFilters.selectedBrawlers.length > 0) {
            setLocalBrawlers([analyticsFilters.selectedBrawlers[0]])
        }
        if (analyticsFilters.selectedMap) {
            setLocalMap({ id: analyticsFilters.selectedMap.id, name: analyticsFilters.selectedMap.name, mode: analyticsFilters.selectedMap.mode })
        }
        setLocalPeriodMode(analyticsFilters.periodMode)
        setLocalSelectedPeriod(analyticsFilters.selectedPeriod)
        setLocalStartDate(analyticsFilters.customStartDate)
        setLocalEndDate(analyticsFilters.customEndDate)
        setIsSynced(true)
        // Trigger data refresh
        setData([])
        setPage(0)
        setHasMore(true)
    }


    // Reset and Fetch when Source/DB or local filters change
    useEffect(() => {
        setData([])
        setPage(0)
        setHasMore(true)
        fetchData(0, true)
    }, [selectedSource, selectedDb, localBrawlers, localTeam, localMap, localPeriodMode, localSelectedPeriod, localStartDate, localEndDate])



    // Helper to resolve name to ID
    const resolveBrawlerId = (name: string | null) => {
        if (!name) return null
        const n = name.toLowerCase().trim()
        const found = brawlers.find(b => b.name.toLowerCase() === n)
        return found ? found.id : null
    }

    const fetchData = async (pageIndex: number, isNewSource: boolean = false) => {
        if (!hasMore && !isNewSource) return

        setLoading(true)
        setError(null)
        try {
            const from = pageIndex * PAGE_SIZE
            const to = from + PAGE_SIZE - 1

            // --- BANS DATA (DB2) ---
            if (selectedDb === 'bans') {
                let query = supabaseOld
                    .from('db2')
                    .select('*')
                    .order('match_date', { ascending: false })
                    .range(from, to)

                // Apply Filters if any
                // Map Filter
                if (localMap?.name) {
                    query = query.eq('map_name', localMap.name)
                }

                // Team Filter (Tag-based)
                if (localTeam && selectedSource === 'teams' && localTeam.players.length > 0) {
                    const tagList = localTeam.players.flatMap(p => {
                        const t = p.TAG.trim().toUpperCase()
                        return t.startsWith('#') ? [t, t.substring(1)] : [`#${t}`, t]
                    })
                    const tags = tagList.map(t => `"${t}"`).join(',')
                    if (tags) {
                        const orConditions = [
                            `player1_tag_team_a.in.(${tags})`,
                            `player2_tag_team_a.in.(${tags})`,
                            `player3_tag_team_a.in.(${tags})`,
                            `player1_tag_team_b.in.(${tags})`,
                            `player2_tag_team_b.in.(${tags})`,
                            `player3_tag_team_b.in.(${tags})`
                        ]
                        query = query.or(orConditions.join(','))
                    }
                }

                // Date Filter
                if (localPeriodMode === 'custom') {
                    if (localStartDate) query = query.gte('match_date', localStartDate)
                    if (localEndDate) query = query.lte('match_date', localEndDate)
                    else query = query.lte('match_date', new Date().toISOString())
                } else if (localPeriodMode === 'days' && localSelectedPeriod && localSelectedPeriod > 0) {
                    const dateThreshold = new Date()
                    dateThreshold.setDate(dateThreshold.getDate() - localSelectedPeriod)
                    query = query.gte('match_date', dateThreshold.toISOString())
                }

                // Brawler Filter
                if (localBrawlers.length > 0 && selectedSource === 'brawlers') {
                    // Check if any selected brawler is in Picks or Bans
                    // This creates a large OR condition
                    const orConditions: string[] = []
                    localBrawlers.forEach(b => {
                        const name = b.name
                        // Picks
                        orConditions.push(`pick1_team_a.eq."${name}"`)
                        orConditions.push(`pick2_team_a.eq."${name}"`)
                        orConditions.push(`pick3_team_a.eq."${name}"`)
                        orConditions.push(`pick1_team_b.eq."${name}"`)
                        orConditions.push(`pick2_team_b.eq."${name}"`)
                        orConditions.push(`pick3_team_b.eq."${name}"`)
                        // Bans
                        orConditions.push(`ban1_team_a.eq."${name}"`)
                        orConditions.push(`ban2_team_a.eq."${name}"`)
                        orConditions.push(`ban3_team_a.eq."${name}"`)
                        orConditions.push(`ban1_team_b.eq."${name}"`)
                        orConditions.push(`ban2_team_b.eq."${name}"`)
                        orConditions.push(`ban3_team_b.eq."${name}"`)
                    })
                    query = query.or(orConditions.join(','))
                }

                const { data: rawResult, error: fetchError } = await query

                if (fetchError) throw fetchError

                if (rawResult) {
                    let result = rawResult
                    // Strict Team Filter Client-Side (>= 2 players)
                    if (localTeam && selectedSource === 'teams' && localTeam.players.length > 0) {
                        const teamTags = new Set(localTeam.players.flatMap(p => {
                            const t = p.TAG.trim().toUpperCase()
                            return t.startsWith('#') ? [t, t.substring(1)] : [`#${t}`, t]
                        }))
                        result = result.filter((row: any) => {
                            const countA = [row.player1_tag_team_a, row.player2_tag_team_a, row.player3_tag_team_a]
                                .filter(t => t && teamTags.has(t)).length
                            const countB = [row.player1_tag_team_b, row.player2_tag_team_b, row.player3_tag_team_b]
                                .filter(t => t && teamTags.has(t)).length
                            return countA >= 2 || countB >= 2
                        })
                    }

                    // Enrich data with IDs
                    const enriched = result.map((row: any) => ({
                        ...row,
                        // Picks Team A
                        pick1_team_a_id: resolveBrawlerId(row.pick1_team_a),
                        pick2_team_a_id: resolveBrawlerId(row.pick2_team_a),
                        pick3_team_a_id: resolveBrawlerId(row.pick3_team_a),
                        // Picks Team B
                        pick1_team_b_id: resolveBrawlerId(row.pick1_team_b),
                        pick2_team_b_id: resolveBrawlerId(row.pick2_team_b),
                        pick3_team_b_id: resolveBrawlerId(row.pick3_team_b),
                        // Bans Team A
                        ban1_team_a_id: resolveBrawlerId(row.ban1_team_a),
                        ban2_team_a_id: resolveBrawlerId(row.ban2_team_a),
                        ban3_team_a_id: resolveBrawlerId(row.ban3_team_a),
                        // Bans Team B
                        ban1_team_b_id: resolveBrawlerId(row.ban1_team_b),
                        ban2_team_b_id: resolveBrawlerId(row.ban2_team_b),
                        ban3_team_b_id: resolveBrawlerId(row.ban3_team_b),
                    }))

                    if (isNewSource) {
                        setData(enriched)
                    } else {
                        setData(prev => [...prev, ...enriched])
                    }
                    if (result.length < PAGE_SIZE) {
                        setHasMore(false)
                    }
                }
                return
            }

            // --- STANDARD DATA (DB1) ---
            // Placeholder: Seul 'standard' fonctionne pour l'instant avec Supabase
            if (selectedDb !== 'standard') {
                // Simulation pour les autres DBs
                setTimeout(() => {
                    setData([])
                    setLoading(false)
                }, 500)
                return
            }

            // When "Brawlers" + "Standard" is selected, use 'db1' table with filters
            // When "Matches" + "Standard" is selected, use 'db1' table (limited to 100)
            const tableName = isDb1Mode ? 'db1' : selectedSource

            if (isDb1Mode) {
                let query = supabase
                    .from('DATABS')
                    .select('*')
                    .eq('type', 'scrim')
                    .order('date', { ascending: false })

                // Apply brawler filter (OR multiple brawlers)
                if (localBrawlers.length > 0 && selectedSource === 'brawlers') {
                    const orParts: string[] = []
                    localBrawlers.forEach(b => {
                        const bid = b.id.toString()
                        orParts.push(
                            `team1_player1_brawler_id.eq.${bid}`,
                            `team1_player2_brawler_id.eq.${bid}`,
                            `team1_player3_brawler_id.eq.${bid}`,
                            `team2_player1_brawler_id.eq.${bid}`,
                            `team2_player2_brawler_id.eq.${bid}`,
                            `team2_player3_brawler_id.eq.${bid}`
                        )
                    })
                    query = query.or(orParts.join(','))
                }

                // Apply map filter
                if (localMap?.name) {
                    query = query.eq('map', localMap.name)
                }

                // Apply team filter (Tag-based)
                if (localTeam && selectedSource === 'teams' && localTeam.players.length > 0) {
                    const tagList = localTeam.players.flatMap(p => {
                        const t = p.TAG.trim().toUpperCase()
                        return t.startsWith('#') ? [t, t.substring(1)] : [`#${t}`, t]
                    })
                    const tags = tagList.map(t => `"${t}"`).join(',')
                    if (tags) {
                        const orConditions = [
                            `team1_player1_tag.in.(${tags})`,
                            `team1_player2_tag.in.(${tags})`,
                            `team1_player3_tag.in.(${tags})`,
                            `team2_player1_tag.in.(${tags})`,
                            `team2_player2_tag.in.(${tags})`,
                            `team2_player3_tag.in.(${tags})`
                        ]
                        query = query.or(orConditions.join(','))
                    }
                }

                // Apply date filters
                if (localPeriodMode === 'custom') {
                    if (localStartDate) query = query.gte('date', localStartDate)
                    if (localEndDate) query = query.lte('date', localEndDate)
                    else query = query.lte('date', new Date().toISOString().split('T')[0])
                } else if (localPeriodMode === 'days' && localSelectedPeriod && localSelectedPeriod > 0) {
                    const dateThreshold = new Date()
                    dateThreshold.setDate(dateThreshold.getDate() - localSelectedPeriod)
                    query = query.gte('date', dateThreshold.toISOString().split('T')[0])
                }

                // Pagination
                query = query.range(from, to)

                const { data: rawResult, error: fetchError } = await query

                if (fetchError) throw fetchError

                if (rawResult) {
                    let result = rawResult
                    // Strict Team Filter Client-Side (>= 2 players)
                    if (localTeam && selectedSource === 'teams' && localTeam.players.length > 0) {
                        const teamTags = new Set(localTeam.players.flatMap(p => {
                            const t = p.TAG.trim().toUpperCase()
                            return t.startsWith('#') ? [t, t.substring(1)] : [`#${t}`, t]
                        }))
                        result = result.filter((row: any) => {
                            const count1 = [row.team1_player1_tag, row.team1_player2_tag, row.team1_player3_tag]
                                .filter(t => t && teamTags.has(t)).length
                            const count2 = [row.team2_player1_tag, row.team2_player2_tag, row.team2_player3_tag]
                                .filter(t => t && teamTags.has(t)).length
                            return count1 >= 2 || count2 >= 2
                        })
                    }

                    if (isNewSource) {
                        setData(result)
                    } else {
                        setData(prev => [...prev, ...result])
                    }
                    if (result.length < PAGE_SIZE) {
                        setHasMore(false)
                    }
                }

            } else {
                // Default fetch without special filters
                const { data: result, error: fetchError } = await supabase
                    .from(tableName)
                    .select('*')
                    .range(from, to)

                if (fetchError) throw fetchError

                if (result) {
                    if (isNewSource) {
                        setData(result)
                    } else {
                        setData(prev => [...prev, ...result])
                    }
                    if (result.length < PAGE_SIZE) {
                        setHasMore(false)
                    }
                }
            }
        } catch (err: any) {
            console.error('Erreur fetch:', err)
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }


    // Infinite Scroll Handler
    const handleScroll = () => {
        if (tableContainerRef.current) {
            const { scrollTop, scrollHeight, clientHeight } = tableContainerRef.current
            // Trigger load when within 50px of bottom
            if (scrollHeight - scrollTop <= clientHeight + 50 && !loading && hasMore) {
                const nextPage = page + 1
                setPage(nextPage)
                fetchData(nextPage)
            }
        }
    }

    // Tri (Client-side sur les données chargées for now)
    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc'
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc'
        }
        setSortConfig({ key, direction })
    }

    // Filter & Sort Logic
    let filtered = [...data].filter(row => {
        if (!filterText) return true
        return Object.values(row).some(val =>
            String(val).toLowerCase().includes(filterText.toLowerCase())
        )
    });

    // Deduplicate in Simplified Mode for DB1 (Matches)
    if (simplifiedMode && isDb1Mode) {
        const setMap = new Map<string, any>();
        
        // Filter out rows without a star player to ensure we only group valid games
        const validGames = filtered.filter(row => row.star_player !== null && row.star_player !== undefined && row.star_player !== '');
        
        validGames.forEach(row => {
            const sid = row.set_id || `single-${row.id}`;
            const existing = setMap.get(sid);

            let rowScore1 = row.result_team1?.toLowerCase() === 'victory' ? 1 : 0;
            let rowScore2 = row.result_team2?.toLowerCase() === 'victory' ? 1 : 0;
            
            const hasSetScore = !!(row.set_score || row.SET_SCORE);
            if (hasSetScore) {
                const parts = String(row.set_score || row.SET_SCORE).split(/[-: ]+/);
                if (parts.length >= 2) {
                    const p1 = parseInt(parts[0]);
                    const p2 = parseInt(parts[1]);
                    if (!isNaN(p1)) rowScore1 = p1;
                    if (!isNaN(p2)) rowScore2 = p2;
                }
            }

            if (!existing) {
                setMap.set(sid, {
                    ...row,
                    score_team1: rowScore1,
                    score_team2: rowScore2,
                    _has_set_score: hasSetScore
                });
            } else {
                let newS1 = existing.score_team1;
                let newS2 = existing.score_team2;
                
                if (hasSetScore) {
                    newS1 = Math.max(newS1, rowScore1);
                    newS2 = Math.max(newS2, rowScore2);
                    existing._has_set_score = true;
                } else if (!existing._has_set_score) {
                    newS1 += rowScore1;
                    newS2 += rowScore2;
                }

                const isNewDecisive = row.is_decisive_game === true || row.is_decisive_game === 'true' || row.is_decisive_game === 1;
                const isOldDecisive = existing.is_decisive_game === true || existing.is_decisive_game === 'true' || existing.is_decisive_game === 1;
                const newGameNum = Number(row.set_game_number || 0);
                const oldGameNum = Number(existing.set_game_number || 0);

                if ((isNewDecisive && !isOldDecisive) || (!isOldDecisive && (newGameNum > oldGameNum))) {
                    Object.assign(existing, row);
                }
                
                existing.score_team1 = newS1;
                existing.score_team2 = newS2;
            }
        });
        filtered = Array.from(setMap.values());
    }

    // Deduplicate rounds in Simplified Mode for DB2 (Bans)
    // Each set has multiple rounds with identical picks/bans — keep only the final round (highest score)
    if (simplifiedMode && selectedDb === 'bans') {
        const setMap = new Map<string, any>();
        filtered.forEach(row => {
            // Rounds within a set share: teams, map, picks, bans
            const key = [
                row.team_a_name, row.team_b_name, row.map_name,
                row.pick1_team_a, row.pick2_team_a, row.pick3_team_a,
                row.pick1_team_b, row.pick2_team_b, row.pick3_team_b,
            ].join('|');
            const existing = setMap.get(key);

            if (!existing) {
                setMap.set(key, row);
            } else {
                // Keep the row with the highest combined score (final round)
                const newTotal = Number(row.score_team_a ?? 0) + Number(row.score_team_b ?? 0);
                const oldTotal = Number(existing.score_team_a ?? 0) + Number(existing.score_team_b ?? 0);
                if (newTotal > oldTotal) {
                    setMap.set(key, row);
                }
            }
        });
        filtered = Array.from(setMap.values());
    }

    const processedData = filtered.sort((a, b) => {
        if (!sortConfig) return 0
        const valA = a[sortConfig.key]
        const valB = b[sortConfig.key]
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1
        return 0
    })

    // Edit Handlers
    const handleEditClick = (row: any) => {
        setEditingRow({ ...row })
        setIsEditModalOpen(true)
    }

    const handleSave = async () => {
        if (!editingRow || !editingRow.id) return
        setUpdateLoading(true)
        try {
            const { error: updateError } = await supabase
                .from(selectedSource)
                .update(editingRow)
                .eq('id', editingRow.id)

            if (updateError) throw updateError

            setData(prev => prev.map(row => row.id === editingRow.id ? editingRow : row))
            setIsEditModalOpen(false)
            setEditingRow(null)
        } catch (err: any) {
            console.error('Erreur update:', err)
            alert('Erreur lors de la sauvegarde: ' + err.message)
        } finally {
            setUpdateLoading(false)
        }
    }

    const handleInputChange = (key: string, value: any) => {
        setEditingRow((prev: any) => ({ ...prev, [key]: value }))
    }

    // Columns
    const columns = data.length > 0 ? Object.keys(data[0]) : []
    const dbInfo = DB_INFO[selectedDb]

    return (
        <div className="min-h-screen p-6 pt-24 text-white space-y-6">
            <div className="max-w-7xl mx-auto space-y-6">

                {/* Top Controls: Database & Title */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="mt-2 text-white">
                        <h1 className="text-3xl font-bold mb-1 flex items-center gap-3">
                            {dbInfo.icon && <dbInfo.icon className="w-8 h-8 text-primary" />}
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">{dbInfo.label}</span>
                        </h1>
                        <p className="text-gray-400 text-sm">{dbInfo.description}</p>
                    </div>

                    {/* No Database Switcher anymore - handled by Navbar */}
                </div>

                {/* Main Toolbar */}
                <div className="bg-gray-900/40 border border-primary/10 rounded-xl p-4 flex flex-col md:flex-row gap-4 justify-between items-center backdrop-blur-sm">
                    {/* Source Tabs */}
                    <div className="flex items-center gap-1 bg-gray-800/50 p-1 rounded-lg">
                        {DATA_SOURCES.map(source => (
                            <button
                                key={source.id}
                                onClick={() => setSelectedSource(source.id)}
                                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${selectedSource === source.id
                                    ? 'bg-primary/20 text-primary shadow-sm border border-primary/20'
                                    : 'text-gray-400 hover:text-gray-200'
                                    }`}
                            >
                                <source.icon className="w-3.5 h-3.5" />
                                {source.label}
                            </button>
                        ))}
                    </div>

                    {/* Search & Actions */}
                    <div className="flex items-center gap-3 w-full md:w-auto">
                        <div className="relative flex-1 md:w-64">
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Rechercher..."
                                value={filterText}
                                onChange={(e) => setFilterText(e.target.value)}
                                className="w-full bg-gray-800/50 border border-gray-700/50 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-primary/50 text-white placeholder-gray-500 transition-colors"
                            />
                        </div>

                        <button className="p-2 rounded-lg bg-gray-800/50 border border-gray-700/50 text-gray-400 hover:text-primary hover:border-primary/30 transition-colors">
                            <Filter className="w-4 h-4" />
                        </button>

                        <button
                            onClick={() => !isLevel2 && setSimplifiedMode(!simplifiedMode)}
                            disabled={isLevel2}
                            className={`p-2 rounded-lg border transition-colors ${simplifiedMode
                                ? 'bg-primary/20 border-primary/50 text-primary'
                                : 'bg-gray-800/50 border-gray-700/50 text-gray-400 hover:text-primary hover:border-primary/30'
                                } ${isLevel2 ? 'cursor-not-allowed opacity-80' : ''}`}
                            title={isLevel2 ? "Mode simplifié forcé pour votre niveau d'accès" : (simplifiedMode ? "Désactiver le mode simplifié" : "Activer le mode simplifié")}
                        >
                            {simplifiedMode ? <List className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
                        </button>

                        <button
                            onClick={() => {
                                setData([])
                                setPage(0)
                                setHasMore(true)
                                fetchData(0, true)
                            }}
                            disabled={loading}
                            className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                    </div>
                </div>

                {/* Local Filters with Sync Option */}
                {(isDb1Mode || selectedDb === 'bans') && (
                    <div className="bg-gray-900/40 border border-primary/10 rounded-xl p-4 backdrop-blur-sm animate-in fade-in slide-in-from-top-2 duration-300 relative z-[50]">
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-sm text-gray-400">
                                    <Users className="w-4 h-4 text-primary" />
                                    <span>Data Filters:</span>
                                </div>

                                <button
                                    onClick={syncFromAnalytics}
                                    className="flex items-center gap-2 px-3 py-1.5 bg-primary/20 hover:bg-primary/30 border border-primary/50 text-primary text-xs font-bold rounded-lg transition-all"
                                >
                                    <RefreshCw className={`w-3 h-3 ${isSynced ? 'text-green-400' : ''}`} />
                                    <span>Sync with Analytics</span>
                                </button>
                            </div>

                            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center flex-wrap">
                                {/* Brawler Selector (Single or Multi) */}
                                {selectedSource === 'brawlers' && (
                                    <SearchableSelect
                                        label="Brawlers:"
                                        placeholder="Select..."
                                        multiple
                                        options={[
                                            { id: 'all', name: 'All Brawlers' },
                                            ...brawlers.map(b => ({ id: b.id, name: b.name, icon: `/brawlers/${b.id}.png` }))
                                        ]}
                                        selectedIds={localBrawlers.map(b => b.id)}
                                        onSelect={(ids) => {
                                            if (ids.includes('all')) {
                                                setLocalBrawlers([]);
                                            } else {
                                                const selected = brawlers.filter(b => ids.includes(b.id));
                                                setLocalBrawlers(selected);
                                            }
                                            setIsSynced(false);
                                        }}
                                    />
                                )}

                                {/* Team Selector */}
                                {selectedSource === 'teams' && (
                                    <SearchableSelect
                                        label="Team:"
                                        placeholder="Select a team..."
                                        options={[
                                            { id: '', name: 'All Teams' },
                                            ...teams.map(t => ({ id: t.name, name: t.name, icon: `/team/${t.name.toLowerCase().replace(/\s+/g, '_')}.png` }))
                                        ]}
                                        selectedIds={localTeam ? [localTeam.name] : ['']}
                                        onSelect={(ids) => {
                                            const team = teams.find(t => t.name === ids[0]);
                                            setLocalTeam(team || null);
                                            setIsSynced(false);
                                        }}
                                    />
                                )}

                                {/* Map Selector */}
                                <SearchableSelect
                                    label="Map:"
                                    placeholder="All Maps"
                                    options={[
                                        { id: '', name: 'All Maps' },
                                        ...maps.map(m => ({ id: m.name, name: m.name, icon: `/maps/${m.id}.png` }))
                                    ]}
                                    selectedIds={localMap ? [localMap.name] : ['']}
                                    onSelect={(ids) => {
                                        const mapName = ids[0] as string;
                                        if (!mapName) {
                                            setLocalMap(null);
                                        } else {
                                            const map = maps.find(m => m.name === mapName);
                                            setLocalMap(map || null);
                                        }
                                        setIsSynced(false);
                                    }}
                                />

                                {/* Period Selector */}
                                <div className="flex items-center gap-2">
                                    <label className="text-xs text-gray-500">Period:</label>
                                    <select
                                        value={localPeriodMode === 'custom' ? 'custom' : (localPeriodMode === 'days' ? localSelectedPeriod?.toString() : 'all')}
                                        onChange={(e) => {
                                            const val = e.target.value
                                            if (val === 'all') {
                                                setLocalPeriodMode('all')
                                                setLocalSelectedPeriod(undefined)
                                            } else if (val === 'custom') {
                                                setLocalPeriodMode('custom')
                                                setLocalSelectedPeriod(undefined)
                                            } else {
                                                setLocalPeriodMode('days')
                                                setLocalSelectedPeriod(parseInt(val))
                                            }
                                            setIsSynced(false)
                                        }}
                                        className="bg-gray-800/50 border border-gray-700/50 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-primary/50"
                                    >
                                        {PERIOD_OPTIONS.map(option => (
                                            <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Custom Date Range */}
                                {localPeriodMode === 'custom' && (
                                    <div className="flex items-center gap-2 animate-in fade-in duration-200">
                                        <Calendar className="w-4 h-4 text-primary" />
                                        <input
                                            type="date"
                                            value={localStartDate}
                                            onChange={(e) => {
                                                setLocalStartDate(e.target.value)
                                                setIsSynced(false)
                                            }}
                                            className="bg-gray-800/50 border border-gray-700/50 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-primary/50"
                                        />
                                        <span className="text-gray-500">→</span>
                                        <input
                                            type="date"
                                            value={localEndDate}
                                            onChange={(e) => {
                                                setLocalEndDate(e.target.value)
                                                setIsSynced(false)
                                            }}
                                            max={new Date().toISOString().split('T')[0]}
                                            className="bg-gray-800/50 border border-gray-700/50 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-primary/50"
                                            placeholder="Today"
                                        />
                                    </div>
                                )}

                                {/* Data Count */}
                                <div className="ml-auto flex items-center gap-2">
                                    <span className="text-xs text-gray-500">{data.length} matches loaded</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}



                {/* Data Table */}
                <div
                    ref={tableContainerRef}
                    onScroll={handleScroll}
                    className="bg-gray-900/40 border border-primary/10 rounded-xl overflow-hidden backdrop-blur-sm relative h-[650px] overflow-y-auto custom-scrollbar transition-colors z-[10]"
                >
                    {/* Empty/Error States */}
                    {error ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-red-400">
                            <AlertCircle className="w-12 h-12 mb-2 opacity-80" />
                            <p>{error}</p>
                        </div>
                    ) : processedData.length === 0 && !loading ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500">
                            <Database className="w-12 h-12 mb-2 opacity-50" />
                            <p>No data found for {dbInfo.label} / {DATA_SOURCES.find(s => s.id === selectedSource)?.label}</p>
                        </div>
                    ) : simplifiedMode && (isDb1Mode || selectedSource === 'teams' || selectedDb === 'bans') ? (
                        <div className="p-4 space-y-3">
                            {/* Graphical Header */}
                            <div className="flex items-center p-0 px-3 rounded-xl overflow-hidden mb-2 text-center text-xs font-black uppercase tracking-tighter border border-transparent">
                                <div className="w-44 py-2 bg-yellow-500 text-black border-r border-black/20 flex-shrink-0">Info</div>
                                <div className="flex-1 py-2 bg-blue-600 text-white min-w-0">Blue Team</div>
                                {selectedDb === 'bans' && <div className="w-24 py-2 bg-gray-800 text-white flex-shrink-0 border-x border-gray-700">Bans</div>}
                                <div className="w-24 py-2 bg-black text-white flex-shrink-0">Score</div>
                                {selectedDb === 'bans' && <div className="w-24 py-2 bg-gray-800 text-white flex-shrink-0 border-x border-gray-700">Bans</div>}
                                <div className="flex-1 py-2 bg-red-600 text-white min-w-0">Red Team</div>
                            </div>

                            {processedData.map((match, idx) => (
                                <div
                                    key={match.id || idx}
                                    className="bg-gray-800/40 border border-gray-700/30 rounded-xl overflow-hidden hover:border-primary/30 transition-all flex items-center p-3 relative group"
                                >
                                    {isAdmin && (
                                        <div className="absolute top-0 right-0 p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => handleEditClick(match)} className="text-gray-500 hover:text-primary"><Pencil className="w-4 h-4" /></button>
                                        </div>
                                    )}

                                    {/* INFOS */}
                                    <div className="flex flex-col w-44 pr-4 border-r border-gray-700/50 flex-shrink-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Calendar className="w-3 h-3 text-primary/70" />
                                            <span className="text-[11px] font-black text-gray-400">{new Date(match.date || match.match_date).toLocaleDateString()}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-lg bg-gray-900 border border-white/10 overflow-hidden flex-shrink-0">
                                                <img src={`/maps/${match.map_id}.png`} alt="" className="w-full h-full object-cover" onError={(e) => (e.target as HTMLImageElement).src = '/maps/default.jpg'} />
                                            </div>
                                            <span className="text-[11px] font-black truncate max-w-[100px]">{match.map || match.map_name}</span>
                                        </div>
                                    </div>

                                    {/* TEAM 1 (BLUE) */}
                                    <div className="flex flex-1 items-center px-4 justify-end min-w-0">
                                        <div className="flex items-center gap-8">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className="w-9 h-9 rounded-xl bg-gray-900/50 p-1 flex items-center justify-center flex-shrink-0 border border-white/5">
                                                    <img src={`/team/${(match.team1_name || match.team_a_name || 'HMB').toLowerCase().replace(/\s+/g, '_')}.png`} className="max-w-full max-h-full object-contain rounded-lg" onError={(e) => (e.target as HTMLImageElement).style.opacity = '0'} alt="" />
                                                </div>
                                                <span className="text-[11px] font-black truncate uppercase tracking-tighter max-w-[100px] leading-none text-right">{match.team1_name || match.team_a_name || 'HMB'}</span>
                                            </div>
                                            <div className="flex gap-1 items-center flex-shrink-0">
                                                {[1, 2, 3].map(p => {
                                                    const bid = match[`team1_player${p}_brawler_id`] || match[`pick${p}_team_a_id`]
                                                    const isStar = match.star_player && (match[`team1_player${p}_tag`] === match.star_player || match[`team1_player${p}_player_name`] === match.star_player);
                                                    return (
                                                        <div key={p} className={`w-9 h-9 rounded-xl bg-gray-900 border overflow-hidden shadow-sm relative ${isStar ? 'border-yellow-500 ring-1 ring-yellow-500/50' : 'border-white/5'}`}>
                                                            <img src={`/brawlers/${bid}.png`} className="w-full h-full object-contain p-0.5" onError={(e) => (e.target as HTMLImageElement).src = '/brawlers/default.png'} alt="" />
                                                            {isStar && (
                                                                <div className="absolute top-0 right-0 bg-yellow-500 p-0.5 rounded-bl-md shadow-lg">
                                                                    <Database className="w-2 h-2 text-black fill-black" /> 
                                                                </div>
                                                            )}
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    </div>

                                    {/* BLUE BANS */}
                                    {selectedDb === 'bans' && (
                                        <div className="w-24 px-2 flex justify-center gap-1 border-r border-gray-700/50 flex-shrink-0">
                                            {[1, 2, 3].map(b => {
                                                const banId = match[`ban${b}_team_a_id`]
                                                if (!banId) return <div key={b} className="w-6 h-6 rounded bg-gray-800/50 border border-white/5" />
                                                return (
                                                    <div key={b} className="w-6 h-6 rounded bg-gray-800 border border-white/10 overflow-hidden grayscale opacity-70">
                                                        <img src={`/brawlers/${banId}.png`} className="w-full h-full object-contain" onError={(e) => (e.target as HTMLImageElement).src = '/brawlers/default.png'} alt="ban" />
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}

                                    {/* SCORE */}
                                    <div className="w-24 flex flex-col items-center justify-center px-2 flex-shrink-0">
                                        <div className="flex items-center gap-2">
                                            {/* Logic for Blue Winner color */}
                                            <span className={`text-xl font-black ${
                                                (match.score_team1 !== undefined && match.score_team2 !== undefined && match.score_team1 > match.score_team2) || 
                                                (match.score_team_a !== undefined && match.score_team_b !== undefined && match.score_team_a > match.score_team_b) ||
                                                (match.winner === 'A' || match.winner?.toLowerCase().includes('team_a')) ||
                                                (!match.set_score && !match.SET_SCORE && match.score_team1 === undefined && match.result_team1 === 'victory')
                                                ? 'text-blue-400' : 'text-gray-600'}`}>
                                                {match.score_team1 ?? match.score_team_a ?? (match.winner === 'A' || match.winner?.toLowerCase().includes('team_a') ? 1 : 0)}
                                            </span>
                                            <span className="text-gray-700 mx-1">:</span>
                                            {/* Logic for Red Winner color */}
                                            <span className={`text-xl font-black ${
                                                (match.score_team1 !== undefined && match.score_team2 !== undefined && match.score_team2 > match.score_team1) || 
                                                (match.score_team_a !== undefined && match.score_team_b !== undefined && match.score_team_b > match.score_team_a) ||
                                                (match.winner === 'B' || match.winner?.toLowerCase().includes('team_b')) ||
                                                (!match.set_score && !match.SET_SCORE && match.score_team1 === undefined && match.result_team2 === 'victory')
                                                ? 'text-red-400' : 'text-gray-600'}`}>
                                                {match.score_team2 ?? match.score_team_b ?? (match.winner === 'B' || match.winner?.toLowerCase().includes('team_b') ? 1 : 0)}
                                            </span>
                                        </div>
                                        {/* Set ID / BO info if available */}
                                        {(match.set_id || match.type || match.tournament_name) && (
                                            <span className="text-[9px] text-gray-500 uppercase tracking-widest truncate max-w-[80px]">{match.type || match.tournament_name || 'BO3'}</span>
                                        )}
                                    </div>

                                    {/* RED BANS */}
                                    {selectedDb === 'bans' && (
                                        <div className="w-24 px-2 flex justify-center gap-1 border-l border-gray-700/50 flex-shrink-0">
                                            {[1, 2, 3].map(b => {
                                                const banId = match[`ban${b}_team_b_id`]
                                                if (!banId) return <div key={b} className="w-6 h-6 rounded bg-gray-800/50 border border-white/5" />
                                                return (
                                                    <div key={b} className="w-6 h-6 rounded bg-gray-800 border border-white/10 overflow-hidden grayscale opacity-70">
                                                        <img src={`/brawlers/${banId}.png`} className="w-full h-full object-contain" onError={(e) => (e.target as HTMLImageElement).src = '/brawlers/default.png'} alt="ban" />
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}

                                    {/* TEAM 2 (RED) */}
                                    <div className="flex flex-1 items-center px-4 justify-start min-w-0">
                                        <div className="flex items-center gap-8 flex-row-reverse">
                                            <div className="flex items-center gap-2 min-w-0 flex-row-reverse">
                                                <div className="w-9 h-9 rounded-xl bg-gray-900/50 p-1 flex items-center justify-center flex-shrink-0 border border-white/5">
                                                    <img src={`/team/${(match.team2_name || match.team_b_name || 'HMB').toLowerCase().replace(/\s+/g, '_')}.png`} className="max-w-full max-h-full object-contain rounded-lg" onError={(e) => (e.target as HTMLImageElement).style.opacity = '0'} alt="" />
                                                </div>
                                                <span className="text-[11px] font-black truncate uppercase tracking-tighter max-w-[100px] leading-none text-left">{match.team2_name || match.team_b_name || 'HMB'}</span>
                                            </div>
                                            <div className="flex gap-1 items-center flex-shrink-0">
                                                {[1, 2, 3].map(p => {
                                                    const bid = match[`team2_player${p}_brawler_id`] || match[`pick${p}_team_b_id`]
                                                    const isStar = match.star_player && (match[`team2_player${p}_tag`] === match.star_player || match[`team2_player${p}_player_name`] === match.star_player);
                                                    return (
                                                        <div key={p} className={`w-9 h-9 rounded-xl bg-gray-900 border overflow-hidden shadow-sm relative ${isStar ? 'border-yellow-500 ring-1 ring-yellow-500/50' : 'border-white/5'}`}>
                                                            <img src={`/brawlers/${bid}.png`} className="w-full h-full object-contain p-0.5" onError={(e) => (e.target as HTMLImageElement).src = '/brawlers/default.png'} alt="" />
                                                            {isStar && (
                                                                <div className="absolute top-0 left-0 bg-yellow-500 p-0.5 rounded-br-md shadow-lg">
                                                                    <Database className="w-2 h-2 text-black fill-black" />
                                                                </div>
                                                            )}
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div className="p-4 text-center">
                                    <Loader2 className="w-6 h-6 text-primary animate-spin mx-auto" />
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto scrollbar-ultra-thin pb-2">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr>
                                        {isAdmin && <th className="p-4 w-16 text-center text-xs font-bold text-primary uppercase tracking-wider bg-gray-900/95">Edit</th>}
                                        {columns.map(col => (
                                            <th
                                                key={col}
                                                className="p-4 text-xs font-bold text-gray-400 uppercase cursor-pointer hover:text-primary transition-colors whitespace-nowrap group bg-gray-900/95"
                                                onClick={() => handleSort(col)}
                                            >
                                                <div className="flex items-center gap-1">
                                                    {col}
                                                    <ArrowUpDown className={`w-3 h-3 transition-opacity ${sortConfig?.key === col ? 'opacity-100 text-primary' : 'opacity-30 group-hover:opacity-100'}`} />
                                                </div>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-800/50">
                                    {processedData.map((row, idx) => (
                                        <tr key={row.id || idx} className="hover:bg-primary/5 transition-colors group">
                                            {isAdmin && (
                                                <td className="p-3 text-center">
                                                    <button
                                                        onClick={() => handleEditClick(row)}
                                                        className="p-1.5 rounded-lg bg-transparent text-gray-500 hover:text-primary hover:bg-primary/10 transition-colors"
                                                        title="Edit"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>
                                                </td>
                                            )}
                                            {columns.map(col => (
                                                <td key={col} className="p-3 text-sm text-gray-300 whitespace-nowrap overflow-hidden text-ellipsis max-w-[200px]">
                                                    {typeof row[col] === 'object' ? JSON.stringify(row[col]) : String(row[col])}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                    {loading && (
                                        <tr>
                                            <td colSpan={columns.length + 1} className="p-4 text-center">
                                                <Loader2 className="w-6 h-6 text-primary animate-spin mx-auto" />
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Footer Status */}
                <div className="flex justify-between text-xs text-gray-500 px-2">
                    <span>Showing {processedData.length} lines</span>
                    {loading && (
                    <div className="py-4 text-center text-gray-400 text-sm flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        <span>{hasMore ? 'Scroll down to load more...' : 'All data loaded'}</span>
                    </div>
                )}
                </div>
            </div>

            {/* Edit Modal */}
            {
                isEditModalOpen && editingRow && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                        <div className="bg-gray-900 border border-primary/20 rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl shadow-primary/10 scale-100 animate-in zoom-in-95 duration-200">
                            <div className="flex items-center justify-between p-4 border-b border-primary/10">
                                <h3 className="text-lg font-bold flex items-center gap-2 text-white">
                                    <Pencil className="w-4 h-4 text-primary" />
                                    Modifier l'entrée <span className="text-gray-500 text-sm font-normal">#{editingRow.id}</span>
                                </h3>
                                <button onClick={() => setIsEditModalOpen(false)} className="text-gray-400 hover:text-white transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="p-6 overflow-y-auto space-y-4 flex-1 scrollbar-thin scrollbar-thumb-gray-700">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {Object.keys(editingRow).map(key => (
                                        <div key={key} className="space-y-1">
                                            <label className="text-xs font-semibold text-primary/80 uppercase tracking-wide">{key}</label>
                                            {key === 'id' ? (
                                                <input
                                                    type="text"
                                                    value={editingRow[key]}
                                                    disabled
                                                    className="w-full bg-gray-950/50 border border-gray-800 rounded-lg px-3 py-2 text-sm text-gray-500 cursor-not-allowed font-mono"
                                                />
                                            ) : (
                                                <input
                                                    type="text"
                                                    value={typeof editingRow[key] === 'object' ? JSON.stringify(editingRow[key]) : editingRow[key]}
                                                    onChange={(e) => handleInputChange(key, e.target.value)}
                                                    className="w-full bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none transition-all placeholder-gray-600"
                                                />
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="p-4 border-t border-primary/10 flex justify-end gap-3 bg-gray-900/50 rounded-b-xl">
                                <button
                                    onClick={() => setIsEditModalOpen(false)}
                                    className="px-4 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                                >
                                    Annuler
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={updateLoading}
                                    className="px-4 py-2 rounded-lg text-sm font-medium bg-primary text-white hover:bg-primary/90 transition-colors flex items-center gap-2 shadow-lg shadow-primary/20"
                                >
                                    {updateLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    Sauvegarder
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }
        </div >
    )
}

// update v1.1
