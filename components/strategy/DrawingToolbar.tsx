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
    MousePointer2,
    Hand
} from 'lucide-react'
import { DrawingTool, DrawingStyle } from '@/types/strategy'
import { useTranslation } from '@/lib/i18n'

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
    { id: DrawingTool.SELECT, icon: MousePointer2, label: 'Select (V)' },
    { id: DrawingTool.HAND, icon: Hand, label: 'Pan (H)' },
    { id: DrawingTool.PEN, icon: Pen, label: 'Pen (P)' },
    { id: DrawingTool.ERASER, icon: Eraser, label: 'Eraser' },
    { id: DrawingTool.RECTANGLE, icon: Square, label: 'Rectangle' },
    { id: DrawingTool.CIRCLE, icon: Circle, label: 'Circle' },
    { id: DrawingTool.LINE, icon: Minus, label: 'Line' },
    { id: DrawingTool.ARROW, icon: ArrowUp, label: 'Arrow' }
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
    const { L } = useTranslation()
    const localizedTools = [
        { id: DrawingTool.SELECT, icon: MousePointer2, label: L('Select (V)', '選択 (V)') },
        { id: DrawingTool.HAND, icon: Hand, label: L('Pan (H)', '移動 (H)') },
        { id: DrawingTool.PEN, icon: Pen, label: L('Pen (P)', 'ペン (P)') },
        { id: DrawingTool.ERASER, icon: Eraser, label: L('Eraser', '消しゴム') },
        { id: DrawingTool.RECTANGLE, icon: Square, label: L('Rectangle', '四角形') },
        { id: DrawingTool.CIRCLE, icon: Circle, label: L('Circle', '円') },
        { id: DrawingTool.LINE, icon: Minus, label: L('Line', '直線') },
        { id: DrawingTool.ARROW, icon: ArrowUp, label: L('Arrow', '矢印') },
    ]
    return (
        <div className="flex flex-col gap-3">
            {/* Tools */}
            <div className="bg-black/40 border border-white/10 rounded-xl p-2.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {L('Tools', 'ツール')}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                    {localizedTools.map(tool => {
                        const Icon = tool.icon
                        const isActive = selectedTool === tool.id
                        return (
                            <button
                                key={tool.id}
                                type="button"
                                onClick={() => onToolChange(tool.id)}
                                className={`h-9 rounded-lg transition-all flex items-center justify-center border ${
                                    isActive
                                        ? 'bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] border-[var(--filter-active-border)] shadow-md shadow-primary/20'
                                        : 'bg-black/30 text-gray-400 hover:text-white hover:bg-white/5 border-white/10'
                                }`}
                                title={tool.label}
                            >
                                <Icon className="w-4 h-4" />
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Color Picker */}
            <div className="bg-black/40 border border-white/10 rounded-xl p-2.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {L('Color', 'カラー')}
                </label>
                <div className="grid grid-cols-5 gap-1.5 mb-2">
                    {colorPresets.map(color => (
                        <button
                            key={color}
                            type="button"
                            onClick={() => onStyleChange({ color })}
                            className={`h-7 rounded-lg transition-all border ${
                                currentStyle.color === color
                                    ? 'border-white ring-2 ring-primary scale-105'
                                    : 'border-white/15 hover:scale-105'
                            }`}
                            style={{ backgroundColor: color }}
                            title={color}
                        />
                    ))}
                    <label
                        className="h-7 rounded-lg border border-white/15 bg-black/50 flex items-center justify-center cursor-pointer overflow-hidden hover:border-white/30"
                        title="Custom color"
                    >
                        <input
                            type="color"
                            value={currentStyle.color}
                            onChange={(e) => onStyleChange({ color: e.target.value })}
                            className="w-8 h-8 cursor-pointer bg-transparent border-0 p-0"
                        />
                    </label>
                </div>
            </div>

            {/* Stroke Width */}
            <div className="bg-black/40 border border-white/10 rounded-xl p-2.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {L('Stroke Width', '線の太さ')}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                    {strokeWidths.map(width => (
                        <button
                            key={width}
                            type="button"
                            onClick={() => onStyleChange({ strokeWidth: width })}
                            className={`h-8 rounded-lg transition-all flex items-center justify-center border ${
                                currentStyle.strokeWidth === width
                                    ? 'bg-[var(--filter-active-bg)] text-[var(--filter-active-text)] border-[var(--filter-active-border)]'
                                    : 'bg-black/30 text-gray-400 hover:text-white hover:bg-white/5 border-white/10'
                            }`}
                            title={`${width}px`}
                        >
                            <div
                                className="rounded-full bg-current"
                                style={{
                                    width: `${Math.min(width, 14)}px`,
                                    height: `${Math.min(width, 14)}px`
                                }}
                            />
                        </button>
                    ))}
                </div>
            </div>

            {/* Actions */}
            <div className="bg-black/40 border border-white/10 rounded-xl p-2.5">
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 block">
                    {L('Actions', '操作')}
                </label>
                <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                        <button
                            type="button"
                            onClick={onUndo}
                            disabled={!canUndo}
                            className={`h-8 rounded-lg transition-all flex items-center justify-center gap-1.5 text-[10px] font-black uppercase border ${
                                canUndo
                                    ? 'bg-black/40 text-white hover:bg-white/10 border-white/10'
                                    : 'bg-black/20 text-gray-600 border-white/5 cursor-not-allowed'
                            }`}
                            title={L('Undo', '元に戻す')}
                        >
                            <Undo2 className="w-3.5 h-3.5" />
                            <span>{L('Undo', '戻す')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onRedo}
                            disabled={!canRedo}
                            className={`h-8 rounded-lg transition-all flex items-center justify-center gap-1.5 text-[10px] font-black uppercase border ${
                                canRedo
                                    ? 'bg-black/40 text-white hover:bg-white/10 border-white/10'
                                    : 'bg-black/20 text-gray-600 border-white/5 cursor-not-allowed'
                            }`}
                            title={L('Redo', 'やり直す')}
                        >
                            <Redo2 className="w-3.5 h-3.5" />
                            <span>{L('Redo', '進む')}</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                        <button
                            type="button"
                            onClick={onSave}
                            className="h-8 rounded-lg transition-all flex items-center justify-center gap-1.5 bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] text-[10px] font-black uppercase shadow-md shadow-primary/20"
                            title={L('Save Plan', 'プランを保存')}
                        >
                            <Save className="w-3.5 h-3.5" />
                            <span>{L('Save', '保存')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onLoad}
                            className="h-8 rounded-lg transition-all flex items-center justify-center gap-1.5 bg-black/40 text-gray-300 hover:text-white hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase"
                            title={L('Load Plan', 'プランを読み込む')}
                        >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>{L('Load', '読込')}</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={onClear}
                        className="h-8 rounded-lg transition-all flex items-center justify-center gap-1.5 bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/30 text-[10px] font-black uppercase"
                        title={L('Clear Canvas', 'ボードをクリア')}
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{L('Clear All', 'すべてクリア')}</span>
                    </button>
                </div>
            </div>
        </div>
    )
}
