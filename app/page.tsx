'use client'

import InteractiveBackground from '../components/InteractiveBackground'
import Hero from '@/components/Hero'
import { useTranslation } from '@/lib/i18n'

export default function Home() {
  const { t } = useTranslation()

  return (
    <div className="relative overflow-hidden h-screen w-full">
      <div className="fixed inset-0 pointer-events-none z-0">
        <InteractiveBackground />
      </div>

      <Hero />

      {/* Hero Section Content (Visible after intro) */}
      <section className="relative h-screen w-full flex flex-col items-center justify-start overflow-hidden pt-[15vh]">
        <div className="reveal-section flex flex-col items-center">
          <h1 className="text-[18vw] font-lilita text-white select-none leading-none">
            LUNE
          </h1>

          <div className="mt-12 flex flex-col items-center gap-2 animate-bounce">
            <span className="text-[10px] uppercase tracking-[0.2em] text-gray-500 font-bold">{t('home.subtitle')}</span>
            <div className="w-[1px] h-10 bg-gradient-to-b from-primary to-transparent" />
          </div>
        </div>
      </section>
    </div>
  )
}

// update v1.1
