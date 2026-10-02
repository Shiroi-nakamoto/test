'use client'

import { useState, useEffect, useCallback } from 'react'
import { Map as MapType } from '@/types/brawlers'
import { DrawingTool, DrawingElement, DrawingStyle, SavedPlan, ElementType, BrawlerIcon } from '@/types/strategy'
import { getAvailableMaps } from '@/lib/analytics/calculations'
import { getAllPlans, savePlan, generatePlanId } from '@/lib/strategy/storage'
import MapSelector from '@/components/analytics/MapSelector'
import StrategyCanvas from '@/components/strategy/StrategyCanvas'
import DrawingToolbar from '@/components/strategy/DrawingToolbar'
import BrawlerIconSelector from '@/components/strategy/BrawlerIconSelector'
import SavedPlansModal from '@/components/strategy/SavedPlansModal'
import { Layers, Save, Maximize2, ChevronDown, ChevronUp } from 'lucide-react'

export default function StrategyPage() {
  const [maps, setMaps] = useState<MapType[]>([])
  const [selectedMap, setSelectedMap] = useState<MapType | null>(null)
  const [isLoadingMaps, setIsLoadingMaps] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isToolsCollapsed, setIsToolsCollapsed] = useState(false)
  const [isBrawlerMenuCollapsed, setIsBrawlerMenuCollapsed] = useState(false)

  // Drawing state
  const [elements, setElements] = useState<DrawingElement[]>([])
  const [selectedTool, setSelectedTool] = useState<DrawingTool>(DrawingTool.PEN)
  const [currentStyle, setCurrentStyle] = useState<DrawingStyle>({
    color: '#ef4444',
    strokeWidth: 4,
    opacity: 1
  })

  // Brawler icon placement
  const [selectedBrawlerId, setSelectedBrawlerId] = useState<number | null>(null)
  const [selectedBrawlerName, setSelectedBrawlerName] = useState<string>('')

  // History for undo/redo
  const [history, setHistory] = useState<DrawingElement[][]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)

  // Saved plans
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([])
  const [showPlansModal, setShowPlansModal] = useState(false)
  const [currentPlanId, setCurrentPlanId] = useState<string | null>(null)
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [planName, setPlanName] = useState('')

  // Load maps
  useEffect(() => {
    async function loadMaps() {
      setIsLoadingMaps(true)
      try {
        const data = await getAvailableMaps()
        setMaps(data)
        if (data.length > 0) {
          setSelectedMap(data[0])
        }
      } catch (error) {
        console.error('Error loading maps:', error)
      } finally {
        setIsLoadingMaps(false)
      }
    }
    loadMaps()
  }, [])

  // Load saved plans
  const refreshPlans = useCallback(() => {
    setSavedPlans(getAllPlans())
  }, [])

  useEffect(() => {
    refreshPlans()
  }, [refreshPlans])

  // Update history when elements change
  const handleElementsChange = useCallback((newElements: DrawingElement[]) => {
    setElements(newElements)

    // Add to history
    const newHistory = history.slice(0, historyIndex + 1)
    newHistory.push(newElements)
    setHistory(newHistory)
    setHistoryIndex(newHistory.length - 1)
  }, [history, historyIndex])

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex(prev => prev - 1)
      setElements(history[historyIndex - 1])
    }
  }, [history, historyIndex])

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(prev => prev + 1)
      setElements(history[historyIndex + 1])
    }
  }, [history, historyIndex])

  const handleClear = useCallback(() => {
    if (confirm('Are you sure you want to clear all drawings?')) {
      handleElementsChange([])
    }
  }, [handleElementsChange])

  const handleStyleChange = useCallback((styleUpdate: Partial<DrawingStyle>) => {
    setCurrentStyle(prev => ({ ...prev, ...styleUpdate }))
  }, [])

  // Handle brawler selection and placement (supports toggle via null)
  const handleSelectBrawler = useCallback((brawlerId: number | null, brawlerName: string) => {
    setSelectedBrawlerId(brawlerId)
    setSelectedBrawlerName(brawlerName)
  }, [])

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
      elements: elements
    }

    savePlan(plan)
    setCurrentPlanId(plan.id)
    setShowSaveDialog(false)
    setPlanName('')
    refreshPlans()
  }, [selectedMap, planName, currentPlanId, elements, refreshPlans])

  // Load plan
  const handleLoadPlan = useCallback((plan: SavedPlan) => {
    // Find and select the map
    const map = maps.find(m => m.id.toString() === plan.mapId)
    if (map) {
      setSelectedMap(map)
    }

    setElements(plan.elements)
    setCurrentPlanId(plan.id)

    // Reset history with loaded elements
    setHistory([plan.elements])
    setHistoryIndex(0)
  }, [maps])

  // Reset when map changes
  useEffect(() => {
    if (selectedMap && !currentPlanId) {
      setElements([])
      setHistory([[]])
      setHistoryIndex(0)
    }
  }, [selectedMap, currentPlanId])

  // Handle Escape key to exit fullscreen
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isFullscreen])

  const mapImageUrl = selectedMap
    ? selectedMap.imageUrl || `/maps/${selectedMap.id}.png`
    : ''

  return (
    <div className="flex flex-col h-[700px] xl:h-[705px] backdrop-blur-xl border border-primary/20 rounded-[2.5rem] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-700">
      {/* Header */}
      <div className="px-8 py-5 border-b border-primary/20 flex-shrink-0 backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <div>
              <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-1">
                STRATEGY <span className="text-primary">PLANNER</span>
              </h1>
              <p className="text-gray-500 text-[10px] font-bold uppercase tracking-widest opacity-70">
                Tactical planning and game strategies
              </p>
            </div>

            {/* Map Selector */}
            <div className="flex items-center gap-3">
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">
                Map:
              </label>
              <div className="w-64">
                <MapSelector
                  maps={maps}
                  selectedMap={selectedMap}
                  onSelectMap={(map: MapType | null) => {
                    setSelectedMap(map)
                    setCurrentPlanId(null)
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary/30 to-purple-500/30 text-white hover:opacity-90 border border-primary/40 transition-all text-sm font-bold flex items-center gap-2 shadow-lg shadow-primary/20"
              title="Full screen mode - Open the map in large view with mini-toolbar"
            >
              <Maximize2 className="w-4 h-4" />
              <span className="hidden md:inline">Full </span> Screen Mode
            </button>
            <button
              onClick={() => setShowPlansModal(true)}
              className="px-4 py-2 rounded-xl bg-primary/20 text-primary hover:bg-primary/30 border border-primary/30 transition-all text-sm font-bold flex items-center gap-2"
            >
              <Layers className="w-4 h-4" />
              Plans ({savedPlans.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar: Drawing Tools */}
        {!isFullscreen && (
          <div className="w-80 border-r border-primary/20 backdrop-blur-sm flex flex-col overflow-y-auto p-6">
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
        )}

        {/* Main Canvas Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {selectedMap ? (
            <div className="flex-1 p-6 md:p-8 flex flex-col animate-in fade-in slide-in-from-right-8 duration-700">
              {/* Map Info Header */}
              {!isFullscreen && (
                <div className="border border-primary/20 rounded-2xl backdrop-blur-sm p-4 mb-4 flex-shrink-0 shadow-xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xl font-black text-white tracking-tighter uppercase">
                        {selectedMap.name}
                      </h2>
                      <p className="text-[10px] text-primary font-black uppercase tracking-widest mt-0.5">
                        {selectedMap.mode}
                      </p>
                    </div>
                    {currentPlanId && (
                      <div className="text-right">
                        <div className="text-xs text-gray-500 font-bold uppercase">Current plan</div>
                        <div className="text-sm text-primary font-bold">
                          {savedPlans.find(p => p.id === currentPlanId)?.name || 'No name'}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Canvas */}
              <div className="flex-1 min-h-0">
                <StrategyCanvas
                  mapImageUrl={mapImageUrl}
                  elements={elements}
                  selectedTool={selectedTool}
                  currentStyle={currentStyle}
                  onElementsChange={handleElementsChange}
                  canUndo={historyIndex > 0}
                  canRedo={historyIndex < history.length - 1}
                  isFullscreen={isFullscreen}
                  onToggleFullscreen={() => setIsFullscreen(false)}
                  selectedBrawlerId={selectedBrawlerId}
                  selectedBrawlerName={selectedBrawlerName}
                  onBrawlerPlaced={() => setSelectedBrawlerId(null)}
                />
              </div>

              {/* Instructions */}
              {!isFullscreen && (
                <div className="mt-4 flex-shrink-0 backdrop-blur-sm border border-white/20 rounded-xl p-3">
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                    💡 Tip: Use Shift+Click or scroll wheel to move the view • Mouse wheel to zoom • Ctrl+Click to fill shapes
                    {selectedBrawlerId && " • Click on the map to place the brawler"}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-600">
              <Layers className="w-16 h-16 opacity-10 mb-4" />
              <p>Select a map to start</p>
            </div>
          )}
        </div>

        {/* Right Sidebar: Brawler Selector */}
        {!isFullscreen && (
          <div className="w-80 border-l border-primary/20 backdrop-blur-sm flex flex-col overflow-hidden p-6">
            <BrawlerIconSelector
              selectedBrawlerId={selectedBrawlerId}
              onSelectBrawler={handleSelectBrawler}
            />
          </div>
        )}
      </div>

      {/* Fullscreen Modal */}
      {isFullscreen && selectedMap && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-xl flex flex-col animate-in fade-in duration-300">
          {/* Mini Header */}
          <div className="px-6 py-4 border-b border-primary/20 flex items-center justify-between backdrop-blur-sm bg-black/40">
            <div className="flex items-center gap-4">
              <h2 className="text-lg font-black text-white tracking-tight">
                {selectedMap.name} <span className="text-primary text-sm">• {selectedMap.mode}</span>
              </h2>
              {currentPlanId && (
                <div className="text-sm text-gray-400">
                  Plan: <span className="text-primary font-bold">{savedPlans.find(p => p.id === currentPlanId)?.name}</span>
                </div>
              )}
            </div>
            <button
              onClick={() => setIsFullscreen(false)}
              className="p-2 rounded-xl bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 transition-all"
              title="Exit full screen mode (Esc)"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Canvas */}
          <div className="flex-1 relative">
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

            {/* Mini Toolbar Overlay - Top Left */}
            <div className={`absolute top-4 left-4 backdrop-blur-xl bg-black/60 border border-white/20 rounded-2xl p-3 shadow-2xl transition-all ${isToolsCollapsed ? 'w-auto' : 'max-w-xs'}`}>
              <div className="flex items-center justify-between gap-4 mb-2">
                {!isToolsCollapsed && <div className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Tools</div>}
                <button
                  onClick={() => setIsToolsCollapsed(!isToolsCollapsed)}
                  className="p-1 hover:bg-white/10 rounded-lg text-white transition-colors"
                >
                  {isToolsCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>

              {!isToolsCollapsed && (
                <>
                  <div className="flex gap-2 mb-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-white/20 scrollbar-track-transparent">
                    {[
                      { id: DrawingTool.SELECT, icon: '↖️', label: 'Select' },
                      { id: DrawingTool.PEN, icon: '✏️', label: 'Pen' },
                      { id: DrawingTool.ERASER, icon: '🧹', label: 'Eraser' },
                      { id: DrawingTool.HAND, icon: '✋', label: 'Hand' },
                      { id: DrawingTool.RECTANGLE, icon: '⬜', label: 'Rectangle' },
                      { id: DrawingTool.CIRCLE, icon: '⭕', label: 'Circle' },
                      { id: DrawingTool.LINE, icon: '➖', label: 'Line' },
                      { id: DrawingTool.ARROW, icon: '➡️', label: 'Arrow' }
                    ].map(tool => (
                      <button
                        key={tool.id}
                        onClick={() => setSelectedTool(tool.id)}
                        className={`p-2 rounded-lg transition-all text-sm flex-shrink-0 ${selectedTool === tool.id
                          ? 'bg-primary text-[var(--color-on-primary)] shadow-lg'
                          : 'bg-black/40 text-gray-400 hover:text-white hover:bg-black/60'
                          }`}
                        title={tool.label}
                      >
                        {tool.icon}
                      </button>
                    ))}
                  </div>

                  {/* Color Presets */}
                  <div className="text-[9px] font-black text-gray-500 uppercase tracking-widest mb-2">Color</div>
                  <div className="flex gap-1.5 mb-3">
                    {['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#ffffff'].map(color => (
                      <button
                        key={color}
                        onClick={() => handleStyleChange({ color })}
                        className={`w-6 h-6 rounded-lg transition-all ${currentStyle.color === color ? 'ring-2 ring-primary scale-110' : ''
                          }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <button
                      onClick={handleUndo}
                      disabled={historyIndex <= 0}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-black/40 text-white text-xs hover:bg-black/60 disabled:opacity-30 transition-all"
                      title="Undo"
                    >
                      ↶
                    </button>
                    <button
                      onClick={handleRedo}
                      disabled={historyIndex >= history.length - 1}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-black/40 text-white text-xs hover:bg-black/60 disabled:opacity-30 transition-all"
                      title="Redo"
                    >
                      ↷
                    </button>
                    <button
                      onClick={handleClear}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-red-500/20 text-red-400 text-xs hover:bg-red-500/30 transition-all"
                      title="Clear"
                    >
                      🗑️
                    </button>
                    <button
                      onClick={handleSave}
                      className="flex-1 px-2 py-1.5 rounded-lg bg-primary/20 text-primary text-xs hover:bg-primary/30 transition-all"
                      title="Save"
                    >
                      💾
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Brawler Selector Overlay - Top Right */}
            <div className={`absolute top-4 right-4 backdrop-blur-xl bg-black/60 border border-white/20 rounded-2xl p-3 shadow-2xl transition-all ${isBrawlerMenuCollapsed ? 'w-auto h-auto' : 'w-72 h-[500px]'}`}>
              <div className="flex items-center justify-between gap-4 mb-2">
                {!isBrawlerMenuCollapsed && <div className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Brawlers</div>}
                <button
                  onClick={() => setIsBrawlerMenuCollapsed(!isBrawlerMenuCollapsed)}
                  className="p-1 hover:bg-white/10 rounded-lg text-white transition-colors"
                >
                  {isBrawlerMenuCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>

              {!isBrawlerMenuCollapsed && (
                <div className="h-full overflow-hidden pb-8">
                  <BrawlerIconSelector
                    selectedBrawlerId={selectedBrawlerId}
                    onSelectBrawler={handleSelectBrawler}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save Dialog */}
      {showSaveDialog && (
        <div
          className="fixed inset-0 z-[100] backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-300"
          onClick={() => setShowSaveDialog(false)}
        >
          <div
            className="w-full max-w-md backdrop-blur-md border border-white/20 rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-black text-white mb-4">
              Save <span className="text-primary">plan</span>
            </h3>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="Plan name..."
              className="w-full px-4 py-3 rounded-xl bg-black/40 border border-white/20 text-white placeholder-gray-600 focus:outline-none focus:border-primary transition-all mb-4"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && confirmSave()}
            />
            <div className="flex gap-3">
              <button
                onClick={() => setShowSaveDialog(false)}
                className="flex-1 px-4 py-2 rounded-xl bg-black/20 text-gray-400 hover:text-white hover:bg-black/40 border border-white/10 transition-all font-bold"
              >
                Cancel
              </button>
              <button
                onClick={confirmSave}
                disabled={!planName.trim()}
                className="flex-1 px-4 py-2 rounded-xl bg-primary text-[var(--color-on-primary)] hover:bg-primary/80 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-bold flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Plans Modal */}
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

// update v1.1
