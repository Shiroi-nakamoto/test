'use client'

import { useState } from 'react'
import { X, Trash2, Download, Upload, FileText } from 'lucide-react'
import { SavedPlan } from '@/types/strategy'
import { deletePlan, exportPlan, importPlan } from '@/lib/strategy/storage'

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
            alert('Erreur lors de l\'export du plan')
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
                    alert('Erreur lors de l\'import du plan')
                }
            }
            reader.readAsText(file)
        }
        input.click()
    }

    return (
        <div
            className="fixed inset-0 z-[100] backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-300"
            onClick={onClose}
        >
            <div
                className="w-full max-w-4xl max-h-[80vh] backdrop-blur-md border border-white/20 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-300"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-6 border-b border-white/20 flex items-center justify-between">
                    <div>
                        <h2 className="text-2xl font-black text-white tracking-tight">
                            PLANS <span className="text-primary">SAUVEGARDÉS</span>
                        </h2>
                        <p className="text-xs text-gray-500 mt-1 font-bold uppercase tracking-widest">
                            {plans.length} plan{plans.length !== 1 ? 's' : ''} disponible{plans.length !== 1 ? 's' : ''}
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleImport}
                            className="p-2 rounded-xl bg-primary/20 text-primary hover:bg-primary/30 border border-primary/30 transition-all"
                            title="Importer un plan"
                        >
                            <Upload className="w-5 h-5" />
                        </button>
                        <button
                            onClick={onClose}
                            className="p-2 rounded-xl bg-black/20 text-white hover:bg-black/40 border border-white/10 transition-all"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Plans List */}
                <div className="flex-1 overflow-y-auto p-6">
                    {plans.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-4">
                            <FileText className="w-16 h-16 opacity-20" />
                            <p className="text-sm">Aucun plan sauvegardé</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {plans.map(plan => (
                                <div
                                    key={plan.id}
                                    className="backdrop-blur-sm border border-white/20 rounded-2xl p-4 hover:border-primary/50 transition-all group"
                                >
                                    {/* Thumbnail placeholder */}
                                    <div className="w-full h-32 bg-black/40 rounded-xl mb-3 flex items-center justify-center overflow-hidden">
                                        {plan.thumbnail ? (
                                            <img src={plan.thumbnail} alt={plan.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <FileText className="w-12 h-12 text-gray-700" />
                                        )}
                                    </div>

                                    {/* Plan Info */}
                                    <h3 className="font-bold text-white mb-1 truncate">{plan.name}</h3>
                                    <p className="text-xs text-gray-500 mb-1 truncate">{plan.mapName}</p>
                                    <p className="text-[10px] text-gray-600">
                                        {new Date(plan.updatedAt).toLocaleDateString('fr-FR', {
                                            day: '2-digit',
                                            month: 'short',
                                            year: 'numeric'
                                        })}
                                    </p>

                                    {/* Actions */}
                                    <div className="mt-3 flex gap-2">
                                        <button
                                            onClick={() => {
                                                onLoadPlan(plan)
                                                onClose()
                                            }}
                                            className="flex-1 px-3 py-2 rounded-lg bg-primary text-[var(--color-on-primary)] text-xs font-bold hover:bg-primary/80 transition-all"
                                        >
                                            Charger
                                        </button>
                                        <button
                                            onClick={() => handleExport(plan.id)}
                                            className="px-3 py-2 rounded-lg bg-black/20 text-gray-400 hover:text-white hover:bg-black/40 transition-all"
                                            title="Exporter"
                                        >
                                            <Download className="w-4 h-4" />
                                        </button>
                                        {confirmDelete === plan.id ? (
                                            <button
                                                onClick={() => handleDelete(plan.id)}
                                                className="px-3 py-2 rounded-lg bg-red-500 text-white text-xs font-bold hover:bg-red-600 transition-all"
                                            >
                                                Confirmer
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => setConfirmDelete(plan.id)}
                                                className="px-3 py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-all"
                                                title="Delete"
                                            >
                                                <Trash2 className="w-4 h-4" />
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

// update v1.1
