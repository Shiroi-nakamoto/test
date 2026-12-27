'use client'

import { useState } from 'react'
import { X, Trash2, Download, Upload, FileText } from 'lucide-react'
import { SavedPlan } from '@/types/strategy'
import { deletePlan, exportPlan, importPlan } from '@/lib/strategy/storage'
import { useTranslation } from '@/lib/i18n'

interface SavedPlansModalProps {
    isOpen: boolean
    onClose: () => void
    plans: SavedPlan[]
    onLoadPlan: (plan: SavedPlan) => void
    onPlansChange: () => void
}

export default function SavedPlansModal({
    isOpen,
    onClose,
    plans,
    onLoadPlan,
    onPlansChange
}: SavedPlansModalProps) {
    const { L } = useTranslation()
    const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

    if (!isOpen) return null

    const handleDelete = (id: string) => {
        deletePlan(id)
        onPlansChange()
        setConfirmDelete(null)
    }

    const handleExport = (id: string) => {
        try {
            const json = exportPlan(id)
            const blob = new Blob([json], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `strategy_plan_${id}.json`
            a.click()
            URL.revokeObjectURL(url)
        } catch (error) {
            console.error('Error exporting plan:', error)
            alert('Error exporting plan')
        }
    }

    const handleImport = () => {
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'application/json'
        input.onchange = (e) => {
            const file = (e.target as HTMLInputElement).files?.[0]
            if (!file) return

            const reader = new FileReader()
            reader.onload = (event) => {
                try {
                    const json = event.target?.result as string
                    importPlan(json)
                    onPlansChange()
                } catch (error) {
                    console.error('Error importing plan:', error)
                    alert('Error importing plan')
                }
            }
            reader.readAsText(file)
        }
        input.click()
    }

    return (
        <div
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
            onClick={onClose}
        >
            <div
                className="w-full max-w-4xl max-h-[80vh] bg-[#0c1017] border border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-black/30">
                    <div>
                        <h2 className="text-lg font-black text-white uppercase tracking-tight">
                            {L('Saved', '保存済み')} <span className="text-primary">{L('Plans', 'プラン')}</span>
                        </h2>
                        <p className="text-[10px] text-gray-400 mt-0.5 font-bold uppercase tracking-widest">
                            {L(`${plans.length} plan${plans.length !== 1 ? 's' : ''} available`, `${plans.length} 件のプラン`)}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleImport}
                            className="px-3 py-1.5 rounded-xl bg-primary/15 text-primary hover:bg-primary/25 border border-primary/30 transition-all text-xs font-black uppercase flex items-center gap-1.5"
                            title={L('Import plan', 'プランをインポート')}
                        >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{L('Import', 'インポート')}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl bg-black/40 text-gray-400 hover:text-white hover:bg-white/10 border border-white/10 transition-all"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Plans List */}
                <div className="flex-1 overflow-y-auto p-5">
                    {plans.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-gray-500 gap-3">
                            <FileText className="w-12 h-12 opacity-25" />
                            <p className="text-xs font-bold uppercase tracking-wider">{L('No saved plans yet', '保存されたプランはありません')}</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                            {plans.map(plan => (
                                <div
                                    key={plan.id}
                                    className="bg-black/40 border border-white/10 rounded-xl p-3.5 hover:border-primary/40 transition-all group"
                                >
                                    <div className="w-full h-28 bg-black/50 border border-white/5 rounded-lg mb-3 flex items-center justify-center overflow-hidden">
                                        {plan.thumbnail ? (
                                            <img src={plan.thumbnail} alt={plan.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <FileText className="w-10 h-10 text-gray-700" />
                                        )}
                                    </div>

                                    <h3 className="text-sm font-black text-white truncate">{plan.name}</h3>
                                    <p className="text-[11px] text-primary font-bold truncate mt-0.5">{plan.mapName}</p>
                                    <p className="text-[10px] text-gray-500 mt-0.5">
                                        {new Date(plan.updatedAt).toLocaleDateString('en-US', {
                                            day: '2-digit',
                                            month: 'short',
                                            year: 'numeric'
                                        })}
                                    </p>

                                    <div className="mt-3 flex gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onLoadPlan(plan)
                                                onClose()
                                            }}
                                            className="flex-1 px-3 py-1.5 rounded-lg bg-primary text-[var(--color-on-primary)] text-[11px] font-black uppercase hover:bg-primary/90 transition-all"
                                        >
                                            {L('Load', '読み込む')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleExport(plan.id)}
                                            className="px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-gray-400 hover:text-white hover:bg-white/10 transition-all"
                                            title={L('Export', 'エクスポート')}
                                        >
                                            <Download className="w-3.5 h-3.5" />
                                        </button>
                                        {confirmDelete === plan.id ? (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(plan.id)}
                                                className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase hover:bg-red-500 transition-all"
                                            >
                                                {L('Confirm', '確定')}
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDelete(plan.id)}
                                                className="px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 hover:bg-red-500/25 transition-all"
                                                title={L('Delete', '削除')}
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
