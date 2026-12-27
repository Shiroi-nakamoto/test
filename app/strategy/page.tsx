'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useTranslation } from '@/lib/i18n'
import { Map as MapType } from '@/types/brawlers'
import { DrawingTool, DrawingElement, DrawingStyle, SavedPlan } from '@/types/strategy'
import { getAvailableMaps } from '@/lib/analytics/calculations'
import { getAllPlans, savePlan, generatePlanId } from '@/lib/strategy/storage'
import { useAnalyticsFilters } from '@/context/AnalyticsContext'
import MapSelector from '@/components/analytics/MapSelector'
import StrategyCanvas from '@/components/strategy/StrategyCanvas'
import DrawingToolbar from '@/components/strategy/DrawingToolbar'
import BrawlerIconSelector from '@/components/strategy/BrawlerIconSelector'
import SavedPlansModal from '@/components/strategy/SavedPlansModal'
import {
  Layers,
  Save,
} from 'lucide-react'

export default function StrategyPage() {
  const { t, L } = useTranslation()
  const { hiddenMaps } = useAnalyticsFilters()

  const [maps, setMaps] = useState<MapType[]>([])
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null)

  // Drawing state
  const [elements, setElements] = useState<DrawingElement[]>([])
  const [selectedTool, setSelectedTool] = useState<DrawingTool>(DrawingTool.PEN)
  const [currentStyle, setCurrentStyle] = useState<DrawingStyle>({
    color: '#ef4444',
    strokeWidth: 4,
    opacity: 1,
  })

  // Brawler icon placement
  const [selectedBrawlerId, setSelectedBrawlerId] = useState<number | null>(null)
  const [selectedBrawlerName, setSelectedBrawlerName] = useState<string>('')

  // History for undo/redo
  const [history, setHistory] = useState<DrawingElement[][]>([[]])
  const [historyIndex, setHistoryIndex] = useState(0)

  // Saved plans
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([])
  const [showPlansModal, setShowPlansModal] = useState(false)
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null)
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [planName, setPlanName] = useState('')

  const visibleMaps = useMemo(
    () => maps.filter((m) => !hiddenMaps.includes(m.id.toString())),
    [maps, hiddenMaps]
  )

  // Load maps
  useEffect(() => {
    async function loadMaps() {
      try {
        const data = await getAvailableMaps()
        setMaps(data)
        if (data.length > 0) {
          const compList = data.filter(
            (m) => !hiddenMaps.includes(m.id.toString())
          )
          setSelectedMap(compList[0] || data[0])
        }
      } catch (error) {
        console.error('Error loading maps:', error)
      }
    }
    loadMaps()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // If selected map becomes hidden via Settings, switch to first visible map
  useEffect(() => {
    if (
      selectedMap &&
      visibleMaps.length > 0 &&
      hiddenMaps.includes(selectedMap.id.toString())
    ) {
      setSelectedMap(visibleMaps[0])
    }
  }, [hiddenMaps, visibleMaps, selectedMap])

  // Load saved plans
  const refreshPlans = useCallback(() => {
    setSavedPlans(getAllPlans())
  }, [])

  useEffect(() => {
    refreshPlans()
  }, [refreshPlans])

  // Update history when elements change
  const handleElementsChange = useCallback(
    (newElements: DrawingElement[]) => {
      setElements(newElements)
      const newHistory = history.slice(0, historyIndex + 1)
      newHistory.push(newElements)
      setHistory(newHistory)
      setHistoryIndex(newHistory.length - 1)
    },
    [history, historyIndex]
  )

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex((prev) => prev - 1)
      setElements(history[historyIndex - 1])
    }
  }, [history, historyIndex])

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex((prev) => prev + 1)
      setElements(history[historyIndex + 1])
    }
  }, [history, historyIndex])

  const handleClear = useCallback(() => {
    if (confirm('Are you sure you want to clear all drawings?')) {
      handleElementsChange([])
    }
  }, [handleElementsChange])

  const handleStyleChange = useCallback((styleUpdate: Partial<DrawingStyle>) => {
    setCurrentStyle((prev) => ({ ...prev, ...styleUpdate }))
  }, [])

  const handleSelectBrawler = useCallback(
    (brawlerId: number | null, brawlerName: string) => {
      setSelectedBrawlerId(brawlerId)
      setSelectedBrawlerName(brawlerName)
    },
    []
  )

  // Save current plan
  const handleSave = useCallback(() => {
    setShowSaveDialog(true)
  }, [])

  const confirmSave = useCallback(() => {
    if (!selectedMap || !planName.trim()) return

    const plan: SavedPlan = {
      id: currentPlanId || generatePlanId(),
      name: planName.trim(),
      mapId: selectedMap.id.toString(),
      mapName: selectedMap.name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      elements,
    }

    savePlan(plan)
    setCurrentPlanId(plan.id)
    setShowSaveDialog(false)
    setPlanName('')
    refreshPlans()
  }, [selectedMap, planName, currentPlanId, elements, refreshPlans])

  // Load plan
  const handleLoadPlan = useCallback(
    (plan: SavedPlan) => {
      const map = maps.find((m) => m.id.toString() === plan.mapId)
      if (map) {
        setSelectedMap(map)
      }

      setElements(plan.elements)
      setCurrentPlanId(plan.id)
      setHistory([plan.elements])
      setHistoryIndex(0)
    },
    [maps]
  )

  // Reset drawings when switching maps
  useEffect(() => {
    if (selectedMap && !currentPlanId) {
      setElements([])
      setHistory([[]])
      setHistoryIndex(0)
    }
  }, [selectedMap, currentPlanId])

  const mapImageUrl = selectedMap
    ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
    : ''

  return (
    <div className="w-full space-y-4 animate-in fade-in duration-500">
      {/* ============================================================ */}
      {/* 1. HEADER (UNIFIED DASHBOARD STYLE)                          */}
      {/* ============================================================ */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white flex items-center gap-2">
          <span className="text-primary">{t('strategy.title')}</span> {t('strategy.titleSuffix')}
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Map Selector */}
          <div className="w-60 sm:w-64">
            <MapSelector
              maps={maps}
              selectedMap={selectedMap}
              onSelectMap={(map: MapType | null) => {
                setSelectedMap(map)
                setCurrentPlanId(null)
              }}
              variant="compact"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPlansModal(true)}
            className="h-10 px-6 min-w-[140px] rounded-xl bg-primary hover:bg-primary/90 text-[var(--color-on-primary)] transition-all text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-primary/20"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t('strategy.plans', { count: savedPlans.length })}</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. MAIN WORKSPACE (NO CLIPPING, FULL HEIGHT VIEWPORT FIT)    */}
      {/* ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr_260px] gap-4 lg:h-[calc(100vh-148px)] lg:min-h-[620px]">
        {/* LEFT PANEL: DRAWING TOOLS */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-3.5 shadow-xl overflow-y-auto custom-scrollbar min-h-0">
          <DrawingToolbar
            selectedTool={selectedTool}
            currentStyle={currentStyle}
            onToolChange={setSelectedTool}
            onStyleChange={handleStyleChange}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onClear={handleClear}
            onSave={handleSave}
            onLoad={() => setShowPlansModal(true)}
            canUndo={historyIndex > 0}
            canRedo={historyIndex < history.length - 1}
          />
        </div>

        {/* CENTER PANEL: MAP CANVAS */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-3 shadow-xl flex flex-col min-h-[540px] lg:min-h-0 overflow-hidden">
          {selectedMap ? (
            <>
              {/* Compact Map Info Header */}
              <div className="px-3 py-2 mb-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between shrink-0">
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <h2 className="text-sm font-black text-white uppercase tracking-wider truncate">
                    {selectedMap.name}
                  </h2>
                  <span className="text-[10px] text-primary font-black uppercase tracking-widest shrink-0">
                    {selectedMap.mode}
                  </span>
                </div>
                {currentPlanId && (
                  <div className="text-[10px] font-bold text-gray-400 shrink-0">
                    {L('Plan:', 'プラン:')}{' '}
                    <span className="text-primary font-black">
                      {savedPlans.find((p) => p.id === currentPlanId)?.name ||
                        L('Untitled', '無題')}
                    </span>
                  </div>
                )}
              </div>

              {/* Full-height Canvas */}
              <div className="flex-1 min-h-0 w-full">
                <StrategyCanvas
                  mapImageUrl={mapImageUrl}
                  elements={elements}
                  selectedTool={selectedTool}
                  currentStyle={currentStyle}
                  onElementsChange={handleElementsChange}
                  canUndo={historyIndex > 0}
                  canRedo={historyIndex < history.length - 1}
                  isFullscreen={false}
                  selectedBrawlerId={selectedBrawlerId}
                  selectedBrawlerName={selectedBrawlerName}
                  onBrawlerPlaced={() => setSelectedBrawlerId(null)}
                />
              </div>

              {/* Compact Footer Hint */}
              <div className="mt-2 px-3 py-1.5 rounded-lg bg-black/30 border border-white/5 shrink-0">
                <p className="text-[9.5px] text-gray-400 font-bold uppercase tracking-wider truncate">
                  {L(
                    'Shift+Drag to pan • Mouse wheel to zoom • Del to remove selected',
                    'Shift+ドラッグで移動 • ホイールで拡大縮小 • Deleteで選択削除'
                  )}
                  {selectedBrawlerId &&
                    L(' • Click map to place selected brawler', ' • マップをクリックしてキャラを配置')}
                </p>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-500 gap-2">
              <Layers className="w-10 h-10 opacity-20" />
              <p className="text-xs font-bold uppercase tracking-wider">
                {L('Select a map to start', 'マップを選択して開始')}
              </p>
            </div>
          )}
        </div>

        {/* RIGHT PANEL: BRAWLERS SELECTOR */}
        <div className="border border-white/10 rounded-xl bg-[#0c1017]/70 backdrop-blur-xl p-3.5 shadow-xl flex flex-col min-h-[420px] lg:min-h-0 overflow-hidden">
          <BrawlerIconSelector
            selectedBrawlerId={selectedBrawlerId}
            onSelectBrawler={handleSelectBrawler}
          />
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. SAVE DIALOG                                               */}
      {/* ============================================================ */}
      {showSaveDialog && (
        <div
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowSaveDialog(false)}
        >
          <div
            className="w-full max-w-md bg-[#0c1017] border border-white/10 rounded-xl shadow-2xl p-5 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-white uppercase tracking-tight mb-3">
              {L('Save', 'プランを')} <span className="text-primary">{L('Plan', '保存')}</span>
            </h3>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder={L('Plan name...', 'プラン名を入力...')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-primary/60 transition-all mb-4"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && confirmSave()}
            />
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowSaveDialog(false)}
                className="flex-1 px-4 py-2 rounded-xl bg-black/40 text-gray-400 hover:text-white hover:bg-white/10 border border-white/10 transition-all text-xs font-black uppercase"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmSave}
                disabled={!planName.trim()}
                className="flex-1 px-4 py-2 rounded-xl bg-primary text-[var(--color-on-primary)] hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all text-xs font-black uppercase flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 5. SAVED PLANS MODAL                                         */}
      {/* ============================================================ */}
      <SavedPlansModal
        isOpen={showPlansModal}
        onClose={() => setShowPlansModal(false)}
        plans={savedPlans}
        onLoadPlan={handleLoadPlan}
        onPlansChange={refreshPlans}
      />
    </div>
  )
}
