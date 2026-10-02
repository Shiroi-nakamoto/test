// components/analytics/ZoomModal.tsx
'use client'

import { X } from 'lucide-react'
import { ReactNode } from 'react'

interface ZoomModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

export default function ZoomModal({ isOpen, onClose, title, children }: ZoomModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-7xl h-[90vh] bg-gradient-to-br from-gray-900 to-gray-950 rounded-xl border border-gray-700/50 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-700/50 flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-700/50 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>
        
        {/* Content */}
        <div className="flex-1 overflow-auto p-4">
          {children}
        </div>
      </div>
    </div>
  )
}

// update v1.1
