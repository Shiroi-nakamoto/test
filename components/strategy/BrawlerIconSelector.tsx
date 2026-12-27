'use client'

import { useState, useMemo } from 'react'
import { Search, X, Check } from 'lucide-react'
import { getAllBrawlers } from '@/lib/brawlers'
import { useTranslation } from '@/lib/i18n'

interface BrawlerIconSelectorProps {
    selectedBrawlerId: number | null
    onSelectBrawler: (brawlerId: number | null, brawlerName: string) => void
}

export default function BrawlerIconSelector({
    selectedBrawlerId,
    onSelectBrawler
}: BrawlerIconSelectorProps) {
    const { t, L } = useTranslation()
    const brawlers = useMemo(() => getAllBrawlers(), [])
    const [searchQuery, setSearchQuery] = useState('')

    const filteredBrawlers = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return brawlers
        return brawlers.filter(b => b.name.toLowerCase().includes(q))
    }, [brawlers, searchQuery])

    const selectedBrawler = useMemo(
        () => brawlers.find(b => b.id === selectedBrawlerId) || null,
        [brawlers, selectedBrawlerId]
    )

    return (
        <div className="flex flex-col gap-2.5 h-full min-h-0">
            <div className="flex items-center justify-between shrink-0">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                    {t('common.brawlers')} ({brawlers.length})
                </span>
                {selectedBrawler && (
                    <button
                        type="button"
                        onClick={() => onSelectBrawler(null, '')}
                        className="text-[10px] font-bold text-primary hover:underline"
                    >
                        {t('common.clear')}
                    </button>
                )}
            </div>

            {/* Search bar */}
            <div className="relative shrink-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('common.searchBrawlers')}
                    className="w-full pl-8 pr-8 py-1.5 rounded-xl bg-black/40 border border-white/10 text-white text-xs placeholder-gray-500 focus:outline-none focus:border-primary/60 transition-all"
                />
                {searchQuery && (
                    <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>

            {/* Selected brawler indicator */}
            {selectedBrawler && (
                <div className="shrink-0 bg-primary/15 border border-primary/40 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                        <img
                            src={`/brawlers/${selectedBrawler.id}.png`}
                            alt={selectedBrawler.name}
                            className="w-6 h-6 rounded-md object-contain shrink-0"
                            onError={(e) => {
                                (e.target as HTMLImageElement).src = '/brawlers/default.png'
                            }}
                        />
                        <div className="min-w-0">
                            <div className="text-[8px] font-black uppercase tracking-widest text-primary/80">
                                {L('Selected — Click on map', '選択中 — マップをクリックして配置')}
                            </div>
                            <div className="text-[11px] font-black text-white uppercase truncate leading-tight">
                                {selectedBrawler.name}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Brawler grid */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 custom-scrollbar">
                {filteredBrawlers.length === 0 ? (
                    <div className="text-center text-gray-500 text-xs py-8 font-bold">
                        {t('common.noResults')}
                    </div>
                ) : (
                    <div className="grid grid-cols-4 gap-1.5">
                        {filteredBrawlers.map(brawler => {
                            const isSelected = selectedBrawlerId === brawler.id
                            return (
                                <button
                                    key={brawler.id}
                                    type="button"
                                    onClick={() => {
                                        if (isSelected) {
                                            onSelectBrawler(null, '')
                                        } else {
                                            onSelectBrawler(brawler.id, brawler.name)
                                        }
                                    }}
                                    className={`relative aspect-square rounded-lg overflow-hidden border bg-black/50 transition-all duration-150 ${
                                        isSelected
                                            ? 'border-primary ring-1 ring-primary scale-[1.03] shadow-lg shadow-primary/25'
                                            : 'border-white/10 hover:border-white/30 hover:scale-[1.03]'
                                    }`}
                                    title={brawler.name}
                                >
                                    <img
                                        src={`/brawlers/${brawler.id}.png`}
                                        alt={brawler.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                            const target = e.target as HTMLImageElement
                                            target.src = '/brawlers/default.png'
                                        }}
                                    />
                                    {isSelected && (
                                        <div className="absolute inset-0 bg-primary/25 flex items-center justify-center">
                                            <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center shadow">
                                                <Check className="w-3.5 h-3.5 text-[var(--color-on-primary)] stroke-[3]" />
                                            </div>
                                        </div>
                                    )}
                                </button>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}
