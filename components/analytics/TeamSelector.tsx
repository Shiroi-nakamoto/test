'use client'

import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Search, ChevronDown, Users, Shield } from 'lucide-react'
import { Team } from '@/lib/teams'
import { useTranslation } from '@/lib/i18n'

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

export default function TeamSelector({ teams, selectedTeam, onSelectTeam, variant = 'default' }: TeamSelectorProps) {
    const { t } = useTranslation()
    const [isOpen, setIsOpen] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const buttonRef = useRef<HTMLButtonElement | null>(null)
    const [dropdownStyle, setDropdownStyle] = useState<{ top: number; left: number; width: number } | null>(null)
    const portalRootRef = useRef<HTMLDivElement | null>(null)

    const isCompact = variant === 'compact'

    useEffect(() => {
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
            setDropdownStyle({
                top: rect.bottom + window.scrollY,
                left: rect.left + window.scrollX,
                width: rect.width,
            })
            setIsOpen(true)
        }
    }

    const closeDropdown = () => {
        setIsOpen(false)
        setSearchTerm('')
    }

    useEffect(() => {
        function handleResizeOrScroll() {
            if (isOpen && buttonRef.current) {
                const rect = buttonRef.current.getBoundingClientRect()
                setDropdownStyle({
                    top: rect.bottom + window.scrollY,
                    left: rect.left + window.scrollX,
                    width: rect.width,
                })
            }
        }
        window.addEventListener('resize', handleResizeOrScroll)
        window.addEventListener('scroll', handleResizeOrScroll)
        return () => {
            window.removeEventListener('resize', handleResizeOrScroll)
            window.removeEventListener('scroll', handleResizeOrScroll)
        }
    }, [isOpen])

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            const target = event.target as Node
            if (
                buttonRef.current &&
                !buttonRef.current.contains(target) &&
                portalRootRef.current &&
                !portalRootRef.current.contains(target)
            ) {
                closeDropdown()
            }
        }
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside)
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
        }
    }, [isOpen])

    const filteredTeams = teams.filter(team => {
        const clean = team.name.trim().toLowerCase()
        if (!clean || clean === '?' || clean === 'unknown' || clean === 'ukn') return false
        return clean.includes(searchTerm.toLowerCase())
    })

    return (
        <div className="relative">
            {/* Selection Button */}
            <button
                ref={buttonRef}
                type="button"
                onClick={() => (isOpen ? closeDropdown() : openDropdown())}
                className={`flex items-center justify-between w-full rounded-xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border border-gray-700/50 hover:border-primary transition-all duration-300 ${
                    isCompact ? 'p-2 h-10' : 'p-4'
                }`}
            >
                <div className="flex items-center space-x-3 overflow-hidden">
                    {selectedTeam ? (
                        <>
                            <div className={`relative rounded-lg overflow-hidden bg-gradient-to-br from-gray-900 to-black flex items-center justify-center border border-white/20 shadow-inner flex-shrink-0 ${
                                isCompact ? 'w-7 h-7' : 'w-12 h-12'
                            }`}>
                                <TeamLogo key={selectedTeam.name} src={selectedTeam.logoUrl} alt={selectedTeam.name} />
                            </div>
                            <div className="text-left overflow-hidden">
                                <span className={`inline-block text-primary font-bold truncate ${
                                    isCompact ? 'text-xs' : 'bg-primary/30 px-2 py-0.5 rounded text-sm mb-1'
                                }`}>
                                    {selectedTeam.name}
                                </span>
                                {!isCompact && (
                                    <div className="text-xs text-gray-400">
                                        {selectedTeam.players.length} {t('common.players')}
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center space-x-2 text-gray-400 text-xs">
                            <Users className="w-4 h-4" />
                            <span>{t('common.selectTeam')}</span>
                        </div>
                    )}
                </div>
                <ChevronDown className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown via Portal */}
            {isOpen && portalRootRef.current && dropdownStyle && createPortal(
                <div
                    style={{
                        position: 'absolute',
                        top: dropdownStyle.top,
                        left: dropdownStyle.left,
                        width: dropdownStyle.width,
                        zIndex: 2147483647,
                    }}
                >
                    <div className="mt-2 rounded-xl bg-[#0d1117] border border-gray-700 shadow-2xl overflow-hidden">
                        {/* Search */}
                        <div className="p-3 border-b border-gray-800 bg-gray-900">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-500" />
                                <input
                                    type="text"
                                    placeholder={t('common.searchTeams')}
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-9 pr-3 py-1.5 bg-black/60 border border-gray-700 rounded-lg text-white text-xs placeholder-gray-500 focus:outline-none focus:border-primary/50"
                                    autoFocus
                                />
                            </div>
                        </div>

                        {/* Teams Grid List */}
                        <div className="max-h-80 overflow-y-auto custom-scrollbar bg-[#0d1117]">
                            {filteredTeams.length === 0 ? (
                                <div className="p-4 text-center text-xs text-gray-500">{t('common.noResults')}</div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-2">
                                    {filteredTeams.map((team) => (
                                        <button
                                            key={team.name}
                                            onClick={() => {
                                                onSelectTeam(team)
                                                closeDropdown()
                                            }}
                                            className={`flex flex-col items-center p-2 rounded-lg transition-all ${
                                                selectedTeam?.name === team.name
                                                    ? 'bg-primary/25 text-primary font-bold shadow-md'
                                                    : 'hover:bg-primary/10 hover:border-primary/20'
                                            }`}
                                        >
                                            <div className="relative w-10 h-10 mb-1 rounded-lg overflow-hidden bg-gradient-to-br from-gray-900 to-black flex items-center justify-center">
                                                <TeamLogo key={team.name} src={team.logoUrl} alt={team.name} />
                                            </div>
                                            <span
                                                className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded transition-all truncate w-full text-center ${
                                                    selectedTeam?.name === team.name
                                                        ? 'text-primary bg-primary/30 font-bold'
                                                        : 'text-white bg-white/10'
                                                }`}
                                                title={team.name}
                                            >
                                                {team.name}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Footer with counter */}
                        <div className="p-2 border-t border-gray-800 text-[10px] text-gray-400 text-center bg-gray-900/80">
                            {filteredTeams.length} / {teams.length} {t('common.teams')}
                        </div>
                    </div>
                </div>,
                portalRootRef.current
            )}
        </div>
    )
}
