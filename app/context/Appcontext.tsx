'use client'

import { createContext, useContext, useState, useEffect, ReactNode, useMemo } from 'react'
import { getStoredCode } from '@/lib/auth'

interface AppSettings {
  theme: 'light' | 'dark' | 'system'
  colorScheme: string
  language: 'en' | 'ja'
  timeRange: string
  region: string
  notifications: boolean
  analytics: boolean
  displayDensity: 'compact' | 'comfortable' | 'spacious'
}

interface AppContextType {
  settings: AppSettings
  updateSettings: (newSettings: Partial<AppSettings>) => void
  saveSettings: () => void
  resetSettings: () => void
  isNavbarOpen: boolean
  setIsNavbarOpen: (isOpen: boolean) => void
}

const defaultSettings: AppSettings = {
  theme: 'dark',
  colorScheme: 'white',
  language: 'en',
  timeRange: 'all',
  region: 'all',
  notifications: true,
  analytics: true,
  displayDensity: 'comfortable',
}

const AppContext = createContext<AppContextType | undefined>(undefined)

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [isNavbarOpen, setIsNavbarOpen] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)

  const storageKey = useMemo(() => {
    const code = getStoredCode();
    return code ? `brawlnalytics-settings-${code}` : 'brawlnalytics-settings';
  }, []);

  // Charger les paramètres depuis localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          setSettings({ ...defaultSettings, ...parsed })
        } catch (error) {
          console.error('Error loading settings:', error)
        }
      }
      setHasLoaded(true)
    }
  }, [])

  // Sauvegarder les paramètres automatiquemen
  useEffect(() => {
    if (hasLoaded && typeof window !== 'undefined') {
      localStorage.setItem(storageKey, JSON.stringify(settings))

      // Appliquer le schéma de couleurs via attribut data (pour éviter de casser next-themes)
      document.documentElement.setAttribute('data-theme', settings.colorScheme)
      document.documentElement.lang = settings.language || 'en'
    }
  }, [settings, hasLoaded])

  const updateSettings = (newSettings: Partial<AppSettings>) => {
    setSettings(prev => ({ ...prev, ...newSettings }))
  }

  const saveSettings = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, JSON.stringify(settings))
    }
  }

  const resetSettings = () => {
    setSettings(defaultSettings)
  }

  return (
    <AppContext.Provider value={{
      settings,
      updateSettings,
      saveSettings,
      resetSettings,
      isNavbarOpen,
      setIsNavbarOpen
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useAppContext() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useAppContext must be used within AppProvider')
  }
  return context
}

// update v1.1
