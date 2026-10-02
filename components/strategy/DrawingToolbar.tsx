'use client'

import {
    Pen,
    Eraser,
    Square,
    Circle,
    Minus,
    ArrowUp,
    Undo2,
    Redo2,
    Trash2,
    Save,
    FolderOpen,
    Download,
    Upload,
    MousePointer2,
    Hand
} from 'lucide-react'
import { DrawingTool, DrawingStyle } from '@/types/strategy'

interface DrawingToolbarProps {
    selectedTool: DrawingTool
    currentStyle: DrawingStyle
    onToolChange: (tool: DrawingTool) => void
    onStyleChange: (style: Partial<DrawingStyle>) => void
    onUndo: () => void
    onRedo: () => void
    onClear: () => void
    onSave: () => void
    onLoad: () => void
    canUndo: boolean
    canRedo: boolean
}

const tools = [
    { id: DrawingTool.SELECT, icon: MousePointer2, label: 'Sélectionner (V)' },
    { id: DrawingTool.HAND, icon: Hand, label: 'Déplacer (H)' },
    { id: DrawingTool.PEN, icon: Pen, label: 'Stylo (P)' },
    { id: DrawingTool.ERASER, icon: Eraser, label: 'Gomme' },
    { id: DrawingTool.RECTANGLE, icon: Square, label: 'Rectangle' },
    { id: DrawingTool.CIRCLE, icon: Circle, label: 'Cercle' },
    { id: DrawingTool.LINE, icon: Minus, label: 'Ligne' },
    { id: DrawingTool.ARROW, icon: ArrowUp, label: 'Flèche' }
]

const colorPresets = [
    '#ef4444', // red
    '#f59e0b', // orange
    '#eab308', // yellow
    '#22c55e', // green
    '#3b82f6', // blue
    '#8b5cf6', // purple
    '#ec4899', // pink
    '#ffffff', // white
    '#000000'  // black
]

const strokeWidths = [2, 4, 6, 8, 12, 16]

export default function DrawingToolbar({
    selectedTool,
    currentStyle,
    onToolChange,
    onStyleChange,
    onUndo,
    onRedo,
    onClear,
    onSave,
    onLoad,
    canUndo,
    canRedo
}: DrawingToolbarProps) {
    return (
        <div className="flex flex-col gap-4">
            {/* Tool Selection */}
            <div className="backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-xl">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 block">
                    Outils
                </label>
                <div className="grid grid-cols-3 gap-2">
                    {tools.map(tool => {
                        const Icon = tool.icon
                        const isActive = selectedTool === tool.id
                        return (
                            <button
                                key={tool.id}
                                onClick={() => onToolChange(tool.id)}
                                className={`
                  p-3 rounded-xl transition-all duration-200 group relative
                  ${isActive
                                        ? 'bg-primary text-[var(--color-on-primary)] shadow-lg shadow-primary/20 border border-primary/50'
                                        : 'bg-black/20 text-gray-400 hover:text-white hover:bg-black/40 border border-white/10'
                                    }
                `}
                                title={tool.label}
                            >
                                <Icon className="w-5 h-5 mx-auto" />
                                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-[9px] font-bold opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                    {tool.label}
                                </span>
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Color Picker */}
            <div className="backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-xl">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 block">
                    Couleur
                </label>
                <div className="grid grid-cols-5 gap-2 mb-3">
                    {colorPresets.map(color => (
                        <button
                            key={color}
                            onClick={() => onStyleChange({ color })}
                            className={`
                w-10 h-10 rounded-lg transition-all duration-200
                ${currentStyle.color === color
                                    ? 'ring-2 ring-primary ring-offset-2 ring-offset-black/40 scale-110'
                                    : 'hover:scale-105'
                                }
              `}
                            style={{ backgroundColor: color }}
                            title={color}
                        />
                    ))}
                </div>
                <input
                    type="color"
                    value={currentStyle.color}
                    onChange={(e) => onStyleChange({ color: e.target.value })}
                    className="w-full h-8 rounded-lg cursor-pointer bg-black/40 border border-white/20"
                />
            </div>

            {/* Stroke Width */}
            <div className="backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-xl">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 block">
                    Épaisseur
                </label>
                <div className="grid grid-cols-3 gap-2">
                    {strokeWidths.map(width => (
                        <button
                            key={width}
                            onClick={() => onStyleChange({ strokeWidth: width })}
                            className={`
                p-2 rounded-lg transition-all duration-200 flex items-center justify-center
                ${currentStyle.strokeWidth === width
                                    ? 'bg-primary text-[var(--color-on-primary)] border border-primary/50'
                                    : 'bg-black/20 text-gray-400 hover:text-white hover:bg-black/40 border border-white/10'
                                }
              `}
                        >
                            <div
                                className="rounded-full bg-current"
                                style={{ width: `${width}px`, height: `${width}px` }}
                            />
                        </button>
                    ))}
                </div>
            </div>

            {/* Actions */}
            <div className="backdrop-blur-md border border-white/20 rounded-2xl p-3 shadow-xl">
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 block">
                    Actions
                </label>
                <div className="flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={onUndo}
                            disabled={!canUndo}
                            className={`
                p-2 rounded-lg transition-all duration-200 flex items-center justify-center gap-2
                ${canUndo
                                    ? 'bg-black/20 text-white hover:bg-black/40 border border-white/10'
                                    : 'bg-black/10 text-gray-600 border border-white/5 cursor-not-allowed'
                                }
              `}
                            title="Annuler"
                        >
                            <Undo2 className="w-4 h-4" />
                        </button>
                        <button
                            onClick={onRedo}
                            disabled={!canRedo}
                            className={`
                p-2 rounded-lg transition-all duration-200 flex items-center justify-center gap-2
                ${canRedo
                                    ? 'bg-black/20 text-white hover:bg-black/40 border border-white/10'
                                    : 'bg-black/10 text-gray-600 border border-white/5 cursor-not-allowed'
                                }
              `}
                            title="Refaire"
                        >
                            <Redo2 className="w-4 h-4" />
                        </button>
                    </div>

                    <button
                        onClick={onClear}
                        className="p-2 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30"
                        title="Effacer tout"
                    >
                        <Trash2 className="w-4 h-4" />
                        <span className="text-xs font-bold">Effacer</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={onSave}
                            className="p-2 rounded-lg transition-all duration-200 flex items-center justify-center gap-1.5 bg-primary/20 text-primary hover:bg-primary/30 border border-primary/30"
                            title="Sauvegarder"
                        >
                            <Save className="w-4 h-4" />
                        </button>
                        <button
                            onClick={onLoad}
                            className="p-2 rounded-lg transition-all duration-200 flex items-center justify-center gap-1.5 bg-primary/20 text-primary hover:bg-primary/30 border border-primary/30"
                            title="Charger"
                        >
                            <FolderOpen className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}

// update v1.1
