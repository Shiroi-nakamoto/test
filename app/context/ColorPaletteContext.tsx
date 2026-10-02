'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'

type ColorPalette = 'blue' | 'green' | 'purple' | 'red' | 'orange'

interface ColorPaletteContextType {
  palette: ColorPalette
  setPalette: (palette: ColorPalette) => void
}

const ColorPaletteContext = createContext<ColorPaletteContextType | undefined>(undefined)

export function ColorPaletteProvider({ children }: { children: React.ReactNode }) {
  const [palette, setPalette] = useState<ColorPalette>('blue')

  useEffect(() => {
    // Récupérer la palette depuis le localStorage au chargement
    const savedPalette = localStorage.getItem('color-palette') as ColorPalette
    if (savedPalette) {
      setPalette(savedPalette)
    }
  }, [])

  useEffect(() => {
    // Sauvegarder la palette dans le localStorage
    localStorage.setItem('color-palette', palette)
    // Appliquer la classe au body
    document.body.classList.remove('theme-blue', 'theme-green', 'theme-purple', 'theme-red', 'theme-orange')
    document.body.classList.add(`theme-${palette}`)
  }, [palette])

  return (
    <ColorPaletteContext.Provider value={{ palette, setPalette }}>
      {children}
    </ColorPaletteContext.Provider>
  )
}

export function useColorPalette() {
  const context = useContext(ColorPaletteContext)
  if (context === undefined) {
    throw new Error('useColorPalette must be used within a ColorPaletteProvider')
  }
  return context
}

// update v1.1
