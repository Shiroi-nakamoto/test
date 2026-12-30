'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import {
  Home,
  Map,
  Users,
  Settings,
  Menu,
  X,
  BarChart3,
  Globe,
  Database,
  LineChart,
  AreaChart,
  PencilRuler,
  ChevronDown,
  Target,
  Crown,
  BrainCircuit,
  Ban,
  PieChart,
  Grid3X3,
  LogOut,
  ScatterChart,
  Sword,
  Swords,
  ClipboardPenLine,
  Sparkles,
  Flame,
} from 'lucide-react'
import { useAuth } from '@/context/AuthProvider'
import { useAppContext } from '../app/context/Appcontext'
import { useTranslation } from '@/lib/i18n'

export default function Navbar() {
  const { isNavbarOpen, setIsNavbarOpen } = useAppContext()
  const { t } = useTranslation()
  const [isDashboardsOpen, setIsDashboardsOpen] = useState(false)
  const [isStrategyOpen, setIsStrategyOpen] = useState(false)
  const dashboardsRef = useRef<HTMLDivElement>(null)
  const strategyRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  const { accessLevel, logout } = useAuth()

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node

      if (dashboardsRef.current && !dashboardsRef.current.contains(target)) {
        setIsDashboardsOpen(false)
      }
      if (strategyRef.current && !strategyRef.current.contains(target)) {
        setIsStrategyOpen(false)
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [])

  const dashboardsItems = [
    { name: t('nav.matches'), href: '/matches', icon: <Sword className="w-4 h-4" /> },
    { name: t('nav.scrims'), href: '/scrims', icon: <Swords className="w-4 h-4" /> },
    { name: t('nav.maps'), href: '/maps', icon: <Map className="w-4 h-4" /> },
    { name: t('nav.brawlers'), href: '/brawlers/analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { name: t('nav.teams'), href: '/teams', icon: <AreaChart className="w-4 h-4" /> },
    { name: t('nav.prediction'), href: '/prediction', icon: <ScatterChart className="w-4 h-4" /> },
    { name: t('nav.globans'), href: '/prediction/globans', icon: <Ban className="w-4 h-4" /> },
    { name: t('nav.draftAssistant'), href: '/prediction/draft', icon: <Sparkles className="w-4 h-4" /> },
    { name: t('nav.seriesImpact'), href: '/prediction/impact', icon: <Flame className="w-4 h-4" /> },
  ]

  const strategyItems = [
    { name: t('nav.positions'), href: '/strategy', icon: <Target className="w-4 h-4" /> },
    { name: t('nav.grids'), href: '/strategy/grille', icon: <Grid3X3 className="w-4 h-4" /> },
  ]



  const otherNavItems = [
    { name: t('nav.home'), href: '/', icon: <Home className="w-4 h-4" /> },
    { name: t('nav.settings'), href: '/settings', icon: <Settings className="w-4 h-4" /> },
  ]

  const isDashboardActive = dashboardsItems.some(item => pathname === item.href)
  const isStrategyActive = strategyItems.some(item => pathname === item.href)

  return (
    <>
      {/* Navbar principale - effet glass */}
      <nav className="z-50 py-3 bg-gray-900/40 backdrop-blur-xl supports-[backdrop-filter]:bg-gray-900/20 relative">
        {/* Glow Line Separator */}
        <div
          className="absolute bottom-0 left-0 right-0 h-[2px] transition-all duration-300 shadow-[0_0_12px_rgba(var(--color-primary-rgb),0.5)]"
          style={{ backgroundColor: 'var(--color-primary)' }}
        ></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-10">

            {/* Logo */}
            <div className="flex items-center">
              <Link href="/" className="flex items-center space-x-3">
                <div className="w-8 h-8 bg-gradient-to-br from-primary to-secondary rounded-lg flex items-center justify-center p-0.5">
                  <Image
                    src="/assets/logo.png"
                    alt="L.U.N.E Logo"
                    width={24}
                    height={24}
                    className="w-full h-full object-contain rounded-md"
                  />
                </div>
                <span className="text-xl font-bold text-primary bg-clip-text text-transparent bg-gradient-to-r from-primary to-secondary">
                  L.U.N.E Analysis
                </span>
              </Link>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center space-x-1">
              {/* Home */}
              {otherNavItems.slice(0, 1).map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`
                                        flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-bold transition-all
                                        ${pathname === item.href
                      ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]'
                      : 'text-gray-300 hover:text-[var(--nav-active-text)] hover:bg-[var(--nav-active-bg)]'
                    }
                                    `}
                >
                  {item.icon}
                  <span>{item.name}</span>
                </Link>
              ))}

              {/* Strategy Dropdown */}
              {(accessLevel >= 2) && (
                <div className="relative" ref={strategyRef}>
                  <button
                    onClick={() => setIsStrategyOpen(!isStrategyOpen)}
                    className={`
                                          flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-bold transition-all relative
                                          ${isStrategyActive || isStrategyOpen
                        ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]'
                        : 'text-gray-300 hover:text-[var(--nav-active-text)] hover:bg-[var(--nav-active-bg)]'
                      }
                                      `}
                  >
                    <PencilRuler className="w-4 h-4" />
                    <span>{t('nav.strategy')}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${isStrategyOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Strategy Menu */}
                  {isStrategyOpen && (
                    <div className="absolute top-full left-0 mt-2 w-48 bg-gray-900/90 backdrop-blur-xl border border-white/10 rounded-xl shadow-2xl p-1 animate-in fade-in zoom-in-95 duration-200">
                      {strategyItems.map((item) => (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={() => setIsStrategyOpen(false)}
                          className={`
                                                      flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-bold transition-all
                                                      ${pathname === item.href
                              ? 'bg-primary/20 text-primary'
                              : 'text-gray-300 hover:text-white hover:bg-white/5'
                            }
                                                  `}
                        >
                          {item.icon}
                          <span>{item.name}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Dashboards Dropdown */}
              <div className="relative" ref={dashboardsRef}>
                <button
                  onClick={() => setIsDashboardsOpen(!isDashboardsOpen)}
                  className={`
                                        flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-bold transition-all relative
                                        ${isDashboardActive || isDashboardsOpen
                      ? 'bg-[var(--nav-active-bg)] text-[var(--nav-active-text)]'
                      : 'text-gray-300 hover:text-[var(--nav-active-text)] hover:bg-[var(--nav-active-bg)]'
                    }
                                    `}
                >
                  <PieChart className="w-4 h-4" />
                  <span>{t('nav.dashboards')}</span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${isDashboardsOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Dashboards Menu */}
                {isDashboardsOpen && (
                  <div className="absolute top-full right-0 mt-2 w-48 bg-gray-900/90 backdrop-blur-xl border border-white/10 rounded-xl shadow-2xl p-1 animate-in fade-in zoom-in-95 duration-200">
                    {dashboardsItems.map((item) => (
                      <Link
                        key={item.name}
                        href={item.href}
                        onClick={() => setIsDashboardsOpen(false)}
                        className={`
                                                    flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-bold transition-all
                                                    ${pathname === item.href
                            ? 'bg-primary/20 text-primary'
                            : 'text-gray-300 hover:text-white hover:bg-white/5'
                          }
                                                `}
                      >
                        {item.icon}
                        <span>{item.name}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Settings */}
              {otherNavItems.slice(1).map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`
                                        flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-bold transition-all
                                        ${pathname === item.href
                      ? 'bg-primary/30 text-primary'
                      : 'text-gray-300 hover:text-white hover:bg-gray-800/50'
                    }
                                    `}
                >
                  {item.icon}
                  <span>{item.name}</span>
                </Link>
              ))}

              {/* Logout Button */}
              <button
                onClick={logout}
                className="flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-bold text-primary hover:text-primary/80 hover:bg-primary/10 transition-all border border-primary/20 hover:border-primary/40"
                title={t('nav.logout')}
              >
                <LogOut className="w-4 h-4" />
                <span className="md:hidden lg:inline">{t('nav.logout')}</span>
              </button>
            </div>

            {/* Mobile menu button */}
            <div className="md:hidden">
              <button
                onClick={() => setIsNavbarOpen(!isNavbarOpen)}
                className="p-2 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800/50 border border-gray-700/50"
              >
                {isNavbarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      <div className={`fixed inset-0 z-40 transition-all duration-300 ${isNavbarOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}`}>
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsNavbarOpen(false)} />
        <div className={`absolute right-0 top-0 h-full w-64 bg-gray-900 shadow-2xl transform transition-transform duration-300 ${isNavbarOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="p-6 space-y-4 pt-20 overflow-y-auto h-full">
            {/* Standard Items Main (Home) */}
            {otherNavItems.slice(0, 1).map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setIsNavbarOpen(false)}
                className={`
                                    flex items-center space-x-3 px-4 py-3 rounded-lg text-base font-bold
                                    ${pathname === item.href
                    ? 'bg-primary/25 text-primary'
                    : 'text-gray-300 hover:text-white hover:bg-gray-800/50'
                  }
                                `}
              >
                {item.icon}
                <span>{item.name}</span>
              </Link>
            ))}

            {/* Strategy Section Mobile */}
            {(accessLevel >= 2) && (
              <div className="px-4 py-2">
                <div className="text-xs font-black text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                  <PencilRuler className="w-3 h-3" />
                  {t('nav.strategy')}
                </div>
                <div className="space-y-1 ml-2 border-l border-white/10 pl-2">
                  {strategyItems.map((item) => (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setIsNavbarOpen(false)}
                      className={`
                                              flex items-center space-x-3 px-4 py-2 rounded-lg text-sm font-bold
                                              ${pathname === item.href
                          ? 'text-primary bg-primary/10'
                          : 'text-gray-400 hover:text-white hover:bg-white/5'
                        }
                                          `}
                    >
                      {item.icon}
                      <span>{item.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Dashboards Section Mobile */}
            <div className="px-4 py-2">
              <div className="text-xs font-black text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                <PieChart className="w-3 h-3" />
                {t('nav.dashboards')}
              </div>
              <div className="space-y-1 ml-2 border-l border-white/10 pl-2">
                {dashboardsItems.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setIsNavbarOpen(false)}
                    className={`
                                            flex items-center space-x-3 px-4 py-2 rounded-lg text-sm font-bold
                                            ${pathname === item.href
                        ? 'text-primary bg-primary/10'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                      }
                                        `}
                  >
                    {item.icon}
                    <span>{item.name}</span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Standard Items End */}
            {otherNavItems.slice(1).map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setIsNavbarOpen(false)}
                className={`
                                    flex items-center space-x-3 px-4 py-3 rounded-lg text-base font-bold
                                    ${pathname === item.href
                    ? 'bg-primary/25 text-primary'
                    : 'text-gray-300 hover:text-white hover:bg-gray-800/50'
                  }
                                `}
              >
                {item.icon}
                <span>{item.name}</span>
              </Link>
            ))}

            {/* Logout Mobile */}
            <button
              onClick={() => {
                logout();
                setIsNavbarOpen(false);
              }}
              className="w-full flex items-center space-x-3 px-4 py-3 rounded-lg text-base font-bold text-primary hover:text-primary/80 hover:bg-primary/10 transition-all text-left"
            >
              <LogOut className="w-5 h-5" />
              <span>{t('nav.logout')}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// update v1.1
