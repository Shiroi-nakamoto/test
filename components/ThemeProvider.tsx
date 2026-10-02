'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'
import { type ThemeProviderProps } from 'next-themes/dist/types'
import { useAppContext } from '../app/context/Appcontext'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

export default function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  const { settings } = useAppContext()
  const pathname = usePathname()
 
  useEffect(() => {
    if (typeof document === 'undefined') return

    let t: number | undefined
    let t2: number | undefined

    const setFavicon = () => {
      const style = getComputedStyle(document.documentElement)
      let color = style.getPropertyValue('--color-primary')?.trim() || '#3b82f6'
      if (!color) color = '#3b82f6'
      const href = `/api/favicon?color=${encodeURIComponent(color)}&t=${Date.now()}`

      const ensureLink = (rel: string, attrs: Record<string, string> = {}) => {
        let link = document.querySelector(`link[rel='${rel}']`) as HTMLLinkElement | null
        if (!link) {
          link = document.createElement('link')
          link.rel = rel
          document.head.appendChild(link)
        }
        Object.entries(attrs).forEach(([k, v]) => link!.setAttribute(k, v))
        link.href = href
      }

      // Primary favicon (SVG)
      ensureLink('icon', { type: 'image/svg+xml', sizes: '64x64' })
      // Shortcut for legacy browsers
      ensureLink('shortcut icon', { type: 'image/svg+xml', sizes: '64x64' })
      // Provide apple-touch-icon as well (some platforms use it)
      ensureLink('apple-touch-icon', { sizes: '180x180' })
    }

    // delay slightly to ensure CSS custom properties (data-theme) have been applied
    t = window.setTimeout(() => setFavicon(), 50)
    
    // on route change (Chrome issue), reapply after a bit more delay
    if (pathname) {
      t2 = window.setTimeout(() => setFavicon(), 150)
    }

    return () => {
      if (t) window.clearTimeout(t)
      if (t2) window.clearTimeout(t2)
    }
  }, [settings.colorScheme, settings.theme, pathname])
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={settings.theme}
      enableSystem={settings.theme === 'system'}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  )
}

// update v1.1
