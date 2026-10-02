'use client'

import { useRef, useEffect } from 'react'
import { gsap } from 'gsap'

interface RegionCardProps {
  title: string;
  description: string;
  isActive?: boolean;
  count?: number;
}

export default function RegionCard({ title, description, isActive = false, count }: RegionCardProps) {
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const card = cardRef.current
    if (!card) return

    const onMouseEnter = () => {
      gsap.to(card, {
        y: -5,
        backgroundColor: 'rgba(var(--color-primary-rgb), 0.15)',
        duration: 0.3,
      })
    }

    const onMouseLeave = () => {
      gsap.to(card, {
        y: 0,
        backgroundColor: isActive ? 'rgba(var(--color-primary-rgb), 0.1)' : 'rgba(17, 24, 39, 0.4)',
        duration: 0.3,
      })
    }

    card.addEventListener('mouseenter', onMouseEnter)
    card.addEventListener('mouseleave', onMouseLeave)

    return () => {
      card.removeEventListener('mouseenter', onMouseEnter)
      card.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [isActive])

  return (
    <div
      ref={cardRef}
      className={`
      group relative p-8 rounded-none border transition-all duration-500 cursor-pointer
      ${isActive
          ? 'bg-primary/10 border-primary/40'
          : 'bg-gray-900/40 border-white/5 hover:border-primary/50'
        }
    `}>
      <div className="relative z-10">
        <div className="flex items-start justify-between mb-6">
          <h3 className="text-xl font-black text-white uppercase tracking-tighter italic">{title}</h3>
          {count !== undefined && (
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest bg-gray-950 px-2 py-1">
              {count} MATCHS
            </span>
          )}
        </div>

        <p className="text-gray-500 text-sm font-light leading-relaxed mb-8">{description}</p>

        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-1.5 h-1.5 bg-primary animate-pulse rounded-full" />
            <span className="text-[10px] text-gray-500 font-black uppercase tracking-[0.2em]">Live Data Feed</span>
          </div>
          <div className="w-4 h-[1px] bg-gray-800" />
        </div>
      </div>
    </div>
  )
}

// update v1.1
