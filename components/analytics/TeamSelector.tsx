'use client'

import { useState, useEffect, useRef } from 'react'
import { Search, ChevronDown, Users, Shield } from 'lucide-react'
import { Team } from '@/lib/teams'

export interface TeamSelectorProps {
    teams: Team[];
    selectedTeam: Team | null;
    onSelectTeam: (team: Team) => void;
    variant?: 'default' | 'compact' | string;
}

const DEFAULT_LOGO = '/team/default.png'

function TeamLogo({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
    const [imgSrc, setImgSrc] = useState<string>(src || DEFAULT_LOGO)
    const [status, setStatus] = useState<'loading' | 'error' | 'success'>('loading')
    const [usedDefault, setUsedDefault] = useState(false)

    useEffect(() => {
        setImgSrc(src || DEFAULT_LOGO)
        setStatus('loading')
        setUsedDefault(!src)
    }, [src])

    const handleError = () => {
        if (!usedDefault) {
            setImgSrc(DEFAULT_LOGO)
            setUsedDefault(true)
            setStatus('loading')
        } else {
            setStatus('error')
        }
    }

    return (
        <div className={`relative w-full h-full flex items-center justify-center ${className}`}>
            {status === 'loading' && (
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                </div>
            )}

            {status === 'error' ? (
                <div className="flex items-center justify-center w-full h-full text-primary/30">
                    <Shield className="w-7 h-7" />
                </div>
            ) : (
                <img
                    src={imgSrc}
                    alt={alt}
                    className={`w-full h-full object-contain p-1.5 transition-opacity duration-500 ${status === 'loading' ? 'opacity-0' : 'opacity-100'}`}
                    onLoad={() => setStatus('success')}
                    onError={handleError}
                />
            )}
        </div>
    )
}

export default function TeamSelector({ teams, selectedTeam, onSelectTeam }: TeamSelectorProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false)
            }
        }
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside)
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
        }
    }, [isOpen])

    const filteredTeams = teams.filter(team =>
        team.name.toLowerCase().includes(searchTerm.toLowerCase())
    )

    return (
        <div className="relative" ref={containerRef}>
            {/* Selection Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center justify-between w-full p-4 rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 hover:border-primary transition-all duration-300"
            >
                <div className="flex items-center space-x-4">
                    {selectedTeam ? (
                        <>
                            <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-gray-900 to-black flex items-center justify-center border border-white group-hover:border-primary/50 transition-colors shadow-inner">
                                <TeamLogo key={selectedTeam.name} src={selectedTeam.logoUrl} alt={selectedTeam.name} />
                            </div>
                            <div className="text-left">
                                <span className="inline-block text-primary bg-primary/30 px-2 py-0.5 rounded font-semibold mb-1">
                                    {selectedTeam.name}
                                </span>
                                <div className="text-xs text-gray-400">
                                    {selectedTeam.players.length} Players
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center space-x-2 text-gray-400">
                            <Users className="w-5 h-5" />
                            <span>Select a Team</span>
                        </div>
                    )}
                </div>
                <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown */}
            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 z-[100] rounded-xl bg-gradient-to-b from-gray-900 to-gray-950 border border-gray-700/50 shadow-2xl overflow-hidden">
                    {/* Search */}
                    <div className="p-4 border-b border-gray-700/50">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
                            <input
                                type="text"
                                placeholder="Search a team..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 bg-gray-800/50 border border-gray-700/50 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
                                autoFocus
                            />
                        </div>
                    </div>

                    {/* Teams List */}
                    <div className="max-h-96 overflow-y-auto custom-scrollbar">
                        {filteredTeams.length === 0 ? (
                            <div className="p-4 text-center text-gray-500">No team found</div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3">
                                {filteredTeams.map(team => (
                                    <button
                                        key={team.name}
                                        onClick={() => {
                                            onSelectTeam(team)
                                            setIsOpen(false)
                                            setSearchTerm('')
                                        }}
                                        className={`flex flex-col items-center p-2 rounded-lg transition-all ${selectedTeam?.name === team.name
                                            ? 'bg-primary/25 text-primary font-bold'
                                            : 'hover:bg-primary/10 hover:border-primary/20'
                                            }`}
                                    >
                                        <div className="relative w-14 h-14 mb-1 rounded-lg overflow-hidden bg-gradient-to-br from-gray-900 to-black flex items-center justify-center">
                                            <TeamLogo key={team.name} src={team.logoUrl} alt={team.name} />
                                        </div>
                                        <span
                                            className={`inline-block text-xs font-medium px-2 py-0.5 rounded transition-all truncate w-full text-center ${selectedTeam?.name === team.name
                                                ? 'text-primary bg-primary/30 font-bold'
                                                : 'text-white bg-white/10'
                                                }`}
                                        >
                                            {team.name}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Footer with counter */}
                    <div className="p-3 border-t border-gray-700/50 text-xs text-gray-400 text-center">
                        {filteredTeams.length} / {teams.length} teams
                    </div>
                </div>
            )}
        </div>
    )
}

// update v1.1
