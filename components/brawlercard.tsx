'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, Star, Zap, Shield, Heart, ExternalLink, Check } from 'lucide-react'
import Image from 'next/image'

interface BrawlerData {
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

interface BrawlerCardProps {
  brawler: BrawlerData
  isSelected?: boolean
  selectionIndex?: number
  selectionDisabled?: boolean
  onSelect?: (brawler: BrawlerData) => void
}

const SLOT_BORDERS = [
  'border-blue-500 shadow-blue-500/30',
  'border-purple-500 shadow-purple-500/30',
  'border-emerald-500 shadow-emerald-500/30',
]
const SLOT_BADGE_BG = ['bg-blue-500', 'bg-purple-500', 'bg-emerald-500']
const SLOT_GLOW = [
  'from-blue-600/20 to-cyan-500/20',
  'from-purple-600/20 to-pink-500/20',
  'from-emerald-600/20 to-teal-500/20',
]

export default function BrawlerCard({ brawler, isSelected, selectionIndex = -1, selectionDisabled, onSelect }: BrawlerCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [imageError, setImageError] = useState(false)

  // URLs de fallback si l'image locale n'existe pas
  const localImagePath = `/brawlers/${brawler.id}.png`
  const cdnImageUrl = `https://cdn.brawlify.com/brawlers/borderless/${brawler.id}.png`
  
  const getRarityColor = () => {
    switch (brawler.rarity) {
      case 'Common': return 'bg-gray-800/50 text-gray-300'
      case 'Rare': return 'bg-blue-900/30 text-blue-300'
      case 'Super Rare': return 'bg-purple-900/30 text-purple-300'
      case 'Epic': return 'bg-pink-900/30 text-pink-300'
      case 'Mythic': return 'bg-orange-900/30 text-orange-300'
      case 'Legendary': return 'bg-yellow-900/30 text-yellow-300'
      default: return 'bg-gray-800/50 text-gray-300'
    }
  }

  const getClassColor = () => {
    switch (brawler.class) {
      case 'Damage Dealer': return 'text-red-400'
      case 'Tank': return 'text-blue-400'
      case 'Controller': return 'text-purple-400'
      case 'Support': return 'text-green-400'
      default: return 'text-gray-400'
    }
  }

  const getClassBgColor = () => {
    switch (brawler.class) {
      case 'Damage Dealer': return 'bg-red-900/20'
      case 'Tank': return 'bg-blue-900/20'
      case 'Controller': return 'bg-purple-900/20'
      case 'Support': return 'bg-green-900/20'
      default: return 'bg-gray-800/30'
    }
  }

  const handleCardClick = () => {
    if (onSelect && !selectionDisabled) {
      onSelect(brawler)
    } else if (onSelect && isSelected) {
      onSelect(brawler) // always allow deselect
    }
  }

  return (
    <div
      className={`group relative p-5 rounded-2xl bg-gradient-to-br from-gray-800/60 to-gray-900/60 border-2 shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-[1.02] ${
        isSelected
          ? `${SLOT_BORDERS[selectionIndex]} shadow-lg`
          : selectionDisabled
            ? 'border-gray-700/30 opacity-50 cursor-not-allowed'
            : 'border-gray-700/50 cursor-pointer'
      }`}
      onClick={handleCardClick}
    >
      
      {/* Selection badge */}
      {isSelected && selectionIndex >= 0 && (
        <div className={`absolute -top-2 -right-2 z-30 w-7 h-7 rounded-full ${SLOT_BADGE_BG[selectionIndex]} flex items-center justify-center shadow-lg ring-2 ring-gray-900`}>
          <span className="text-white text-xs font-bold">{selectionIndex + 1}</span>
        </div>
      )}

      {/* Glow effect */}
      <div className={`absolute -inset-1 bg-gradient-to-r ${isSelected ? SLOT_GLOW[selectionIndex] + ' opacity-100' : 'from-blue-600/10 to-cyan-500/10 opacity-0 group-hover:opacity-100'} rounded-2xl blur-xl transition-opacity duration-500`}></div>
      
      {/* Inner border effect */}
      <div className="absolute inset-0 border border-blue-500/10 rounded-2xl pointer-events-none"></div>
      
      <div className="relative z-10">
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-xl font-bold text-white">{brawler.name}</h3>
              <span className={`text-xs font-medium px-2 py-1 rounded-full ${getRarityColor()}`}>
                {brawler.rarity}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-sm font-medium px-2 py-1 rounded ${getClassBgColor()} ${getClassColor()}`}>
                {brawler.class}
              </span>
              <span className="text-xs text-gray-500">ID: {brawler.id}</span>
            </div>
          </div>
          
          <button
            onClick={(e) => { e.stopPropagation(); setIsExpanded(!isExpanded); }}
            className="p-2 rounded-lg bg-gray-800/50 hover:bg-gray-700/50 transition-colors"
            aria-label={isExpanded ? "Réduire" : "Développer"}
          >
            {isExpanded ? 
              <ChevronUp className="w-4 h-4 text-gray-400" /> : 
              <ChevronDown className="w-4 h-4 text-gray-400" />
            }
          </button>
        </div>

        {/* Brawler Image */}
        <div className="relative w-full aspect-square mb-6 rounded-xl overflow-hidden bg-gradient-to-br from-gray-900 to-black border border-gray-700/50">
          <div className="relative w-full h-full">
            {/* Version avec Image de Next.js (optimisé) */}
            <Image
              src={imageError ? cdnImageUrl : localImagePath}
              alt={brawler.name}
              fill
              className="object-contain p-4"
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              onError={() => {
                console.log(`Image locale non trouvée: ${brawler.id}.png, utilisation du CDN`);
                setImageError(true);
              }}
              priority={brawler.rarity === 'Legendary'}
            />
            
            {/* Alternative avec balise img standard */}
            {/* 
            <img
              src={imageError ? cdnImageUrl : localImagePath}
              alt={brawler.name}
              className="w-full h-full object-contain p-4"
              onError={() => setImageError(true)}
              loading="lazy"
            />
            */}
          </div>
          
          {/* Stats overlay */}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent p-4">
            <div className="grid grid-cols-4 gap-2">
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Heart className="w-3 h-3 text-red-400" />
                  <span className="text-xs text-white font-semibold">{brawler.health}</span>
                </div>
                <div className="text-[10px] text-gray-400">Health</div>
              </div>
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Zap className="w-3 h-3 text-yellow-400" />
                  <span className="text-xs text-white font-semibold">{brawler.attack}/10</span>
                </div>
                <div className="text-[10px] text-gray-400">Attack</div>
              </div>
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Shield className="w-3 h-3 text-blue-400" />
                  <span className="text-xs text-white font-semibold">{brawler.defense}/10</span>
                </div>
                <div className="text-[10px] text-gray-400">Defense</div>
              </div>
              <div className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1">
                  <Star className="w-3 h-3 text-purple-400" />
                  <span className="text-xs text-white font-semibold">{brawler.utility}/10</span>
                </div>
                <div className="text-[10px] text-gray-400">Utility</div>
              </div>
            </div>
          </div>
        </div>

        {/* Abilities Section */}
        <div className="mb-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3 flex items-center gap-2">
            <Star className="w-4 h-4 text-yellow-500" />
            <span>Abilities</span>
          </h4>
          
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              {brawler.starPowers && brawler.starPowers.length > 0 ? (
                brawler.starPowers.map((sp) => (
                  <div
                    key={sp.id}
                    className="text-xs text-gray-300 bg-gray-800/40 rounded px-3 py-2 hover:bg-gray-700/50 transition-colors"
                  >
                    <div className="font-medium text-yellow-300">{sp.name}</div>
                    <div className="text-[10px] text-gray-500 mt-1">Star Power</div>
                  </div>
                ))
              ) : (
                <div className="text-xs text-gray-500 bg-gray-800/30 rounded px-3 py-2 italic">
                  No star powers
                </div>
              )}
            </div>
            
            <div className="space-y-2">
              {brawler.gadgets && brawler.gadgets.length > 0 ? (
                brawler.gadgets.map((gadget) => (
                  <div
                    key={gadget.id}
                    className="text-xs text-gray-300 bg-gray-800/40 rounded px-3 py-2 hover:bg-gray-700/50 transition-colors"
                  >
                    <div className="font-medium text-blue-300">{gadget.name}</div>
                    <div className="text-[10px] text-gray-500 mt-1">Gadget</div>
                  </div>
                ))
              ) : (
                <div className="text-xs text-gray-500 bg-gray-800/30 rounded px-3 py-2 italic">
                  No gadgets
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Expanded Details */}
        {isExpanded && (
          <div className="mt-4 pt-4 border-t border-gray-700/50 space-y-4 animate-fadeIn">
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-3">Statistics</h4>
              <div className="space-y-3">
                {[
                  { label: 'Health', value: brawler.health, max: 8000, color: 'from-red-500 to-red-400' },
                  { label: 'Attack', value: brawler.attack, max: 10, color: 'from-yellow-500 to-yellow-400' },
                  { label: 'Defense', value: brawler.defense, max: 10, color: 'from-blue-500 to-blue-400' },
                  { label: 'Utility', value: brawler.utility, max: 10, color: 'from-purple-500 to-purple-400' }
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                      <span>{stat.label}</span>
                      <span>{stat.label === 'Health' ? stat.value : `${stat.value}/${stat.max}`}</span>
                    </div>
                    <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
                      <div 
                        className={`h-full bg-gradient-to-r ${stat.color} rounded-full`}
                        style={{ 
                          width: `${(stat.value / stat.max) * 100}%`,
                          maxWidth: '100%'
                        }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-800/50">
              <div className="flex items-center gap-2">
                <ExternalLink className="w-3 h-3" />
                <span>External Links:</span>
              </div>
              <div className="flex gap-3">
                <a 
                  href={`https://brawlify.com/brawlers/detail/${brawler.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 transition-colors hover:underline"
                >
                  Brawlify
                </a>
                <a 
                  href={`https://brawl-stars.fandom.com/wiki/${brawler.name}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-400 hover:text-purple-300 transition-colors hover:underline"
                >
                  Wiki
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Decorative line */}
        <div className="mt-4 h-px bg-gradient-to-r from-transparent via-gray-700 to-transparent"></div>
      </div>
    </div>
  )
}

// update v1.1
