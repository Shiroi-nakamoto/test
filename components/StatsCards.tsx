'use client'

import { useRef, useEffect } from 'react'
import { gsap } from 'gsap'

interface StatsCardProps {
  label: string;
  value: string | number;
  description?: string;
  trend?: string;
}

export default function StatsCard({ label, value, description, trend }: StatsCardProps) {
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const card = cardRef.current
    if (!card) return

    const onMouseEnter = () => {
      gsap.to(card, {
        y: -10,
        scale: 1.02,
        duration: 0.4,
        ease: 'power2.out',
        borderColor: 'rgba(var(--color-primary-rgb), 0.4)',
      })
    }

    const onMouseLeave = () => {
      gsap.to(card, {
        y: 0,
        scale: 1,
        duration: 0.4,
        ease: 'power2.out',
        borderColor: 'rgba(55, 65, 81, 0.5)',
      })
    }

    card.addEventListener('mouseenter', onMouseEnter)
    card.addEventListener('mouseleave', onMouseLeave)

    return () => {
      card.removeEventListener('mouseenter', onMouseEnter)
      card.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [])

  return (
    <div
      ref={cardRef}
      className="group relative p-6 rounded-2xl bg-gray-950/40 border border-gray-700/50 backdrop-blur-md shadow-xl transition-colors duration-300 overflow-hidden"
    >
      {/* Background Glow */}
      <div className="absolute -inset-1 bg-gradient-to-r from-primary/5 to-secondary/5 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>

      {/* Content */}
      <div className="relative z-10">
        <p className="text-gray-500 text-[10px] font-black tracking-[0.2em] mb-4 uppercase">{label}</p>

        <div className="flex items-end justify-between">
          <p className="text-4xl font-black text-white tracking-tighter">{value}</p>

          {trend && (
            <span className="px-2 py-1 bg-primary/10 text-primary text-[10px] font-black rounded uppercase tracking-wider">
              {trend}
            </span>
          )}
        </div>

        {description && (
          <p className="text-gray-500 text-xs mt-3 leading-relaxed">{description}</p>
        )}

        <div className="mt-6 h-[2px] w-8 bg-primary rounded-full group-hover:w-full transition-all duration-700"></div>
      </div>
    </div>
  )
}

// update v1.1
