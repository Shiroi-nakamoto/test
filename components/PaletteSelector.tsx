'use client'

import { useColorPalette } from '../app/context/ColorPaletteContext'

const palettes = [
  { id: 'blue', name: 'Blue', primaryColor: '#3b82f6' },
  { id: 'green', name: 'Green', primaryColor: '#10b981' },
  { id: 'purple', name: 'Purple', primaryColor: '#8b5cf6' },
  { id: 'red', name: 'Red', primaryColor: '#ef4444' },
  { id: 'orange', name: 'Orange', primaryColor: '#f97316' },
] as const

export default function PaletteSelector() {
  const { palette, setPalette } = useColorPalette()

  return (
    <div>
      <p className="text-gray-700 dark:text-gray-300 font-medium mb-4">Color Palette</p>
      <div className="flex flex-wrap gap-4">
        {palettes.map((pal) => (
          <button
            key={pal.id}
            onClick={() => setPalette(pal.id)}
            className={`flex flex-col items-center p-3 rounded-lg border-2 ${palette === pal.id ? 'border-primary' : 'border-gray-300 dark:border-gray-700'}`}
          >
            <div
              className="w-12 h-12 rounded-full mb-2"
              style={{ backgroundColor: pal.primaryColor }}
            />
            <span className="text-sm text-gray-700 dark:text-gray-300">{pal.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// update v1.1
