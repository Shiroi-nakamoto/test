'use client'

import { useState, useEffect } from 'react'
import { Search, X } from 'lucide-react'

interface BrawlerIconSelectorProps {
    selectedBrawlerId: number | null
    onSelectBrawler: (brawlerId: number, brawlerName: string) => void
}

interface BrawlerInfo {
    id: number
    name: string
}

export default function BrawlerIconSelector({
    selectedBrawlerId,
    onSelectBrawler
}: BrawlerIconSelectorProps) {
    const [brawlers, setBrawlers] = useState<BrawlerInfo[]>([])
    const [searchQuery, setSearchQuery] = useState('')
    const [isLoading, setIsLoading] = useState(true)

    // Load brawlers from index
    useEffect(() => {
        async function loadBrawlers() {
            try {
                const response = await fetch('/brawlers/_index.json')
                const data = await response.json()
                setBrawlers(data.downloaded || [])
            } catch (error) {
                console.error('Error loading brawlers:', error)
            } finally {
                setIsLoading(false)
            }
        }
        loadBrawlers()
    }, [])

    // Filter brawlers based on search
    const filteredBrawlers = brawlers.filter(b =>
        b.name.toLowerCase().includes(searchQuery.toLowerCase())
    )

    return (
        <div className="flex flex-col gap-3 h-full">
            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">
                Brawlers
            </label>

            {/* Search bar */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search..."
                    className="w-full pl-9 pr-9 py-2 rounded-xl bg-black/40 border border-white/20 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-primary transition-all"
                />
                {searchQuery && (
                    <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Brawler grid */}
            <div className="flex-1 overflow-y-auto">
                {isLoading ? (
                    <div className="text-center text-gray-500 text-sm py-8">
                        Loading...
                    </div>
                ) : filteredBrawlers.length === 0 ? (
                    <div className="text-center text-gray-500 text-sm py-8">
                        Aucun brawler trouvé
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-2">
                        {filteredBrawlers.map(brawler => {
                            const isSelected = selectedBrawlerId === brawler.id
                            return (
                                <button
                                    key={brawler.id}
                                    onClick={() => {
                                        // Toggle: if already selected, deselect; otherwise select
                                        if (isSelected) {
                                            onSelectBrawler(null as any, '')
                                        } else {
                                            onSelectBrawler(brawler.id, brawler.name)
                                        }
                                    }}
                                    className={`
                    relative aspect-square rounded-xl overflow-hidden transition-all duration-200
                    ${isSelected
                                            ? 'ring-2 ring-primary ring-offset-2 ring-offset-black/40 scale-105 shadow-lg shadow-primary/30'
                                            : 'hover:scale-105 hover:ring-2 hover:ring-white/20'
                                        }
                  `}
                                    title={brawler.name}
                                >
                                    <img
                                        src={`/brawlers/${brawler.id}.png`}
                                        alt={brawler.name}
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                            const target = e.target as HTMLImageElement
                                            target.src = '/brawlers/16000000.png' // Fallback to Shelly
                                        }}
                                    />
                                    {isSelected && (
                                        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                                            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                                                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                                </svg>
                                            </div>
                                        </div>
                                    )}
                                </button>
                            )
                        })}
                    </div>
                )}
            </div>

            {selectedBrawlerId && (
                <div className="backdrop-blur-md border border-white/20 rounded-xl p-2 text-center">
                    <div className="text-[9px] text-gray-500 font-bold uppercase tracking-widest">
                        Sélectionné
                    </div>
                    <div className="text-xs text-primary font-bold mt-0.5">
                        {brawlers.find(b => b.id === selectedBrawlerId)?.name || 'Inconnu'}
                    </div>
                </div>
            )}

            <div className="backdrop-blur-md border border-white/20 rounded-xl p-2">
                <p className="text-[9px] text-gray-500 font-bold uppercase tracking-widest text-center">
                    💡 Click on a brawler then on the map to place it
                </p>
            </div>
        </div>
    )
}

// update v1.1
