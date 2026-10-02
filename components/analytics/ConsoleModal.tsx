'use client'

import { X, Terminal } from 'lucide-react'
import { ReactNode } from 'react'

interface ConsoleModalProps {
    isOpen: boolean
    onClose: () => void
    title?: string
    children: ReactNode
}

export default function ConsoleModal({ isOpen, onClose, title = "Console", children }: ConsoleModalProps) {
    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="relative w-full max-w-md bg-gray-900/95 border border-primary/20 rounded-xl shadow-2xl flex flex-col overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-primary/20 flex items-center justify-between bg-primary/5">
                    <div className="flex items-center gap-2 text-primary">
                        <Terminal className="w-5 h-5" />
                        <h2 className="text-lg font-bold text-white">{title}</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-white/10 rounded-lg transition-colors text-gray-400 hover:text-white"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 space-y-4">
                    {children}
                </div>
            </div>
        </div>
    )
}

// update v1.1
