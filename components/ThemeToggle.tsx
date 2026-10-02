'use client'

import { Moon, Sun, Monitor } from 'lucide-react'
import { useAppContext } from '../app/context/Appcontext'

export default function ThemeToggle() {
  const { settings, updateSettings } = useAppContext()

  const toggleTheme = () => {
    const themes = ['light', 'dark', 'system'] as const
    const currentIndex = themes.indexOf(settings.theme)
    const nextTheme = themes[(currentIndex + 1) % themes.length]
    updateSettings({ theme: nextTheme })
  }

  const getThemeIcon = () => {
    switch (settings.theme) {
      case 'dark':
        return <Moon className="w-5 h-5" />
      case 'light':
        return <Sun className="w-5 h-5" />
      case 'system':
        return <Monitor className="w-5 h-5" />
      default:
        return <Sun className="w-5 h-5" />
    }
  }

  const getThemeLabel = () => {
    switch (settings.theme) {
      case 'dark': return 'Sombre'
      case 'light': return 'Clair'
      case 'system': return 'Système'
      default: return 'Clair'
    }
  }

  return (
    <button
      onClick={toggleTheme}
      className="flex items-center space-x-2 px-3 py-2 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors"
      aria-label="Changer le thème"
    >
      {getThemeIcon()}
      <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
        {getThemeLabel()}
      </span>
    </button>
  )
}

// update v1.1
