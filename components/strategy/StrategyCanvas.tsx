import { useRef, useState, useEffect, useCallback } from 'react'
import { DrawingTool, ElementType, DrawingElement, DrawingStyle, PenStroke, EraserStroke, BrawlerIcon } from '@/types/strategy'
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react'

// Helper to generate IDs
const generateId = () => Math.random().toString(36).substr(2, 9)

type ResizeHandleType = 'tl' | 'tr' | 'bl' | 'br' | 'start' | 'end' | 'radius' | 'resize' | null

interface StrategyCanvasProps {
    mapImageUrl: string
    elements: DrawingElement[]
    selectedTool: DrawingTool
    currentStyle: DrawingStyle
    onElementsChange: (elements: DrawingElement[]) => void
    onUndo?: () => void
    onRedo?: () => void
    canUndo?: boolean
    canRedo?: boolean
    isFullscreen?: boolean
    onToggleFullscreen?: () => void
    selectedBrawlerId?: number | null
    selectedBrawlerName?: string
    onBrawlerPlaced?: () => void
}

export default function StrategyCanvas({
    mapImageUrl,
    elements,
    selectedTool,
    currentStyle,
    onElementsChange,
    isFullscreen = false,
    onToggleFullscreen,
    selectedBrawlerId = null,
    selectedBrawlerName = '',
    onBrawlerPlaced
}: StrategyCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const containerRef = useRef<HTMLDivElement>(null)
    const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null)

    // UI State
    const [isDrawing, setIsDrawing] = useState(false)
    const [currentElement, setCurrentElement] = useState<DrawingElement | null>(null)

    // View State
    const [zoom, setZoom] = useState(1)
    const [pan, setPan] = useState({ x: 0, y: 0 })
    const [isPanning, setIsPanning] = useState(false)
    const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 })

    // Selection State
    const [selectedElementId, setSelectedElementId] = useState<string | null>(null)
    const [isDraggingElement, setIsDraggingElement] = useState(false)
    const [dragStartPos, setDragStartPos] = useState({ x: 0, y: 0 })
    const [resizeHandle, setResizeHandle] = useState<ResizeHandleType>(null)

    // Map State
    const [mapImage, setMapImage] = useState<HTMLImageElement | null>(null)
    const [mapDimensions, setMapDimensions] = useState({ width: 0, height: 0, offsetX: 0, offsetY: 0, scale: 1 })

    // Load Map Image
    useEffect(() => {
        const img = new Image()
        img.src = mapImageUrl
        img.onload = () => {
            setMapImage(img)
            // Initialize offscreen canvas (buffer for drawings)
            const offscreen = document.createElement('canvas')
            offscreen.width = img.width
            offscreen.height = img.height
            offscreenCanvasRef.current = offscreen
            updateMapDimensions(img)
        }
    }, [mapImageUrl])

    // Update Dimensions on Resize
    const updateMapDimensions = useCallback((img: HTMLImageElement) => {
        if (!containerRef.current) return
        const { clientWidth, clientHeight } = containerRef.current
        if (clientWidth <= 0 || clientHeight <= 0) return

        // Update canvas size
        if (canvasRef.current) {
            canvasRef.current.width = clientWidth
            canvasRef.current.height = clientHeight
        }

        const padding = 16
        const availW = Math.max(100, clientWidth - padding * 2)
        const availH = Math.max(100, clientHeight - padding * 2)
        const scale = Math.min(availW / img.width, availH / img.height)
        const scaledWidth = img.width * scale
        const scaledHeight = img.height * scale

        setMapDimensions({
            width: scaledWidth,
            height: scaledHeight,
            // Center the map in the view
            offsetX: (clientWidth - scaledWidth) / 2,
            offsetY: (clientHeight - scaledHeight) / 2,
            scale: scale
        })
    }, [])

    useEffect(() => {
        const handleResize = () => {
            if (mapImage) updateMapDimensions(mapImage)
        }
        window.addEventListener('resize', handleResize)

        let observer: ResizeObserver | null = null
        if (containerRef.current && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => {
                if (mapImage) updateMapDimensions(mapImage)
            })
            observer.observe(containerRef.current)
        }

        // Trigger once immediately when mapImage or fullscreen changes
        if (mapImage) updateMapDimensions(mapImage)

        return () => {
            window.removeEventListener('resize', handleResize)
            if (observer) observer.disconnect()
        }
    }, [mapImage, updateMapDimensions, isFullscreen])

    // Coordinate Conversion Helpers
    // Convert Screen Pixels -> Map Image Pixels
    const getMapCoordinates = (clientX: number, clientY: number) => {
        if (!canvasRef.current) return { x: 0, y: 0 }
        const rect = canvasRef.current.getBoundingClientRect()

        // Screen -> Canvas (0,0 is top-left of canvas)
        const canvasX = clientX - rect.left
        const canvasY = clientY - rect.top

        // Canvas -> Zoomed/Panned Space -> Normalized Space
        // Logic: 
        // 1. Un-pan: (x - pan.x)
        // 2. Un-zoom: / zoom
        const worldX = (canvasX - pan.x) / zoom
        const worldY = (canvasY - pan.y) / zoom

        // 3. Un-offset: - mapDimensions.offsetX
        // 4. Un-scale: / mapDimensions.scale
        return {
            x: (worldX - mapDimensions.offsetX) / mapDimensions.scale,
            y: (worldY - mapDimensions.offsetY) / mapDimensions.scale
        }
    }

    // Drawing Logic (Offscreen Buffer)
    const drawElementsToContext = (ctx: CanvasRenderingContext2D, elems: DrawingElement[]) => {
        elems.forEach(el => {
            // Eraser Logic: Remove pixels from the drawing layer
            if (el.type === ElementType.ERASER_STROKE) {
                const eraser = el as EraserStroke
                if (eraser.points.length < 2) return

                ctx.globalCompositeOperation = 'destination-out'
                ctx.beginPath()
                ctx.lineWidth = eraser.style.strokeWidth
                ctx.lineCap = 'round'
                ctx.lineJoin = 'round'
                ctx.moveTo(eraser.points[0].x, eraser.points[0].y)
                eraser.points.forEach(p => ctx.lineTo(p.x, p.y))
                ctx.stroke()
                ctx.globalCompositeOperation = 'source-over'
            } else {
                drawElement(ctx, el)
            }
        })
    }

    const drawElement = (ctx: CanvasRenderingContext2D, element: DrawingElement) => {
        ctx.strokeStyle = element.style.color
        ctx.lineWidth = element.style.strokeWidth
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'

        switch (element.type) {
            case ElementType.PEN_STROKE:
                const stroke = element as PenStroke
                if (stroke.points.length < 2) return
                ctx.beginPath()
                ctx.moveTo(stroke.points[0].x, stroke.points[0].y)
                stroke.points.forEach(p => ctx.lineTo(p.x, p.y))
                ctx.stroke()
                break

            case ElementType.RECTANGLE:
                // Cast to any to access shape props
                const rect = element as any
                ctx.beginPath()
                ctx.rect(rect.x, rect.y, rect.width, rect.height)
                if (element.style.fillColor) {
                    ctx.save()
                    ctx.fillStyle = element.style.fillColor
                    ctx.globalAlpha = 0.2
                    ctx.fill()
                    ctx.restore()
                }
                ctx.stroke()
                break

            case ElementType.CIRCLE:
                const circle = element as any
                ctx.beginPath()
                ctx.arc(circle.x, circle.y, circle.radius, 0, Math.PI * 2)
                if (element.style.fillColor) {
                    ctx.save()
                    ctx.fillStyle = element.style.fillColor
                    ctx.globalAlpha = 0.2
                    ctx.fill()
                    ctx.restore()
                }
                ctx.stroke()
                break

            case ElementType.LINE:
                const line = element as any
                ctx.beginPath()
                ctx.moveTo(line.x1, line.y1)
                ctx.lineTo(line.x2, line.y2)
                ctx.stroke()
                break

            case ElementType.ARROW:
                const arrow = element as any
                const headLength = 30 // Fixed size relative to map
                const angle = Math.atan2(arrow.y2 - arrow.y1, arrow.x2 - arrow.x1)

                ctx.beginPath()
                ctx.moveTo(arrow.x1, arrow.y1)
                ctx.lineTo(arrow.x2, arrow.y2)
                ctx.stroke()

                // Arrow Head
                ctx.beginPath()
                ctx.moveTo(arrow.x2, arrow.y2)
                ctx.lineTo(arrow.x2 - headLength * Math.cos(angle - Math.PI / 6), arrow.y2 - headLength * Math.sin(angle - Math.PI / 6))
                ctx.lineTo(arrow.x2 - headLength * Math.cos(angle + Math.PI / 6), arrow.y2 - headLength * Math.sin(angle + Math.PI / 6))
                ctx.lineTo(arrow.x2, arrow.y2)
                ctx.fillStyle = element.style.color
                ctx.fill()
                break

            case ElementType.BRAWLER_ICON:
                const icon = element as BrawlerIcon
                // Background
                ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
                ctx.beginPath()
                ctx.arc(icon.x, icon.y, icon.size / 2, 0, Math.PI * 2)
                ctx.fill()

                // Selection Highlight (only when not purely erasing)
                if (selectedElementId === icon.id) {
                    ctx.shadowColor = '#00ff00'
                    ctx.shadowBlur = 15
                    ctx.strokeStyle = '#00ff00'
                    ctx.lineWidth = 4
                } else {
                    ctx.strokeStyle = element.style.color
                    ctx.lineWidth = 2
                    ctx.shadowBlur = 0
                }

                ctx.stroke()
                ctx.shadowBlur = 0

                const img = new Image()
                img.src = `/brawlers/${icon.brawlerId}.png`

                if (img.complete) {
                    ctx.save()
                    ctx.beginPath()
                    ctx.arc(icon.x, icon.y, icon.size / 2 - 2, 0, Math.PI * 2)
                    ctx.clip()
                    ctx.drawImage(img, icon.x - icon.size / 2, icon.y - icon.size / 2, icon.size, icon.size)
                    ctx.restore()
                } else {
                    img.onload = () => { }
                }
                break
        }
    }

    const drawSelectionUI = (ctx: CanvasRenderingContext2D, element: DrawingElement) => {
        ctx.save()
        ctx.strokeStyle = '#00ff00'
        ctx.lineWidth = 2 / mapDimensions.scale // Keep line thin relative to map
        ctx.fillStyle = '#white'

        const handleSize = 10 / mapDimensions.scale

        const drawHandle = (x: number, y: number) => {
            ctx.beginPath()
            ctx.fillStyle = '#fff'
            ctx.strokeStyle = '#00ff00'
            ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize)
            ctx.strokeRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize)
        }

        if (element.type === ElementType.RECTANGLE) {
            const rect = element as any
            ctx.strokeRect(rect.x, rect.y, rect.width, rect.height)
            drawHandle(rect.x, rect.y) // TL
            drawHandle(rect.x + rect.width, rect.y) // TR
            drawHandle(rect.x, rect.y + rect.height) // BL
            drawHandle(rect.x + rect.width, rect.y + rect.height) // BR
        }
        else if (element.type === ElementType.CIRCLE) {
            const circle = element as any
            ctx.beginPath()
            ctx.arc(circle.x, circle.y, circle.radius, 0, Math.PI * 2)
            ctx.stroke()
            ctx.beginPath()
            ctx.rect(circle.x - circle.radius, circle.y - circle.radius, circle.radius * 2, circle.radius * 2)
            ctx.setLineDash([5 / mapDimensions.scale, 5 / mapDimensions.scale])
            ctx.stroke()
            ctx.setLineDash([])
            drawHandle(circle.x + circle.radius, circle.y) // Radius handle
        }
        else if (element.type === ElementType.LINE || element.type === ElementType.ARROW) {
            const line = element as any
            drawHandle(line.x1, line.y1) // Start
            drawHandle(line.x2, line.y2) // End
        }
        else if (element.type === ElementType.BRAWLER_ICON) {
            const icon = element as BrawlerIcon
            ctx.beginPath()
            ctx.arc(icon.x, icon.y, icon.size / 2 + 5, 0, Math.PI * 2)
            ctx.stroke()
            // Resize handle at bottom right of the bounding box
            const r = icon.size / 2
            drawHandle(icon.x + r, icon.y + r)
        }

        ctx.restore()
    }

    const redrawCanvas = useCallback(() => {
        const canvas = canvasRef.current
        const ctx = canvas?.getContext('2d')
        const offscreen = offscreenCanvasRef.current
        const offCtx = offscreen?.getContext('2d')

        if (!canvas || !ctx || !offscreen || !offCtx || !mapImage) return

        // 1. Clear Main Screen
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        // 2. Prepare Offscreen (Drawing Layer) in Map Coordinates
        offCtx.clearRect(0, 0, offscreen.width, offscreen.height)

        // Draw all existing elements to offscreen
        // Pen strokes and Erasers composited together
        drawElementsToContext(offCtx, elements)

        // Draw current active element to offscreen
        // If select tool is dragging a shape, we might skip drawing it here if update is live in elements
        // But currentElement is for NEW shapes being drawn
        if (currentElement) {
            drawElement(offCtx, currentElement)
        }

        // 3. Compose on Main Canvas
        ctx.save()

        // Apply View Transform (Pan/Zoom)
        ctx.translate(pan.x, pan.y)
        ctx.scale(zoom, zoom)

        // Apply Map Transform (Center/Scale)
        // We render map at (offsetX, offsetY)
        ctx.translate(mapDimensions.offsetX, mapDimensions.offsetY)
        ctx.scale(mapDimensions.scale, mapDimensions.scale)

        // A. Draw Map Image (0,0 target)
        ctx.drawImage(mapImage, 0, 0)

        // B. Draw Offscreen Layer (Drawings) on top
        // Since eraser used destination-out on offscreen, transparent pixels reveal map
        ctx.drawImage(offscreen, 0, 0)

        // C. Draw Selection UI (Handles)
        if (selectedTool === DrawingTool.SELECT && selectedElementId) {
            const el = elements.find(e => e.id === selectedElementId)
            if (el) {
                drawSelectionUI(ctx, el)
            }
        }

        ctx.restore()

    }, [elements, currentElement, mapImage, mapDimensions, pan, zoom, selectedElementId, selectedTool])

    useEffect(() => {
        let animationFrameId: number
        const render = () => {
            redrawCanvas()
            animationFrameId = requestAnimationFrame(render)
        }
        render()
        return () => cancelAnimationFrame(animationFrameId)
    }, [redrawCanvas])

    // Hit Testing Methods
    const getHandleRect = (x: number, y: number) => {
        const size = 20 / mapDimensions.scale // Larger hit area
        return { x: x - size / 2, y: y - size / 2, width: size, height: size }
    }

    const checkHandleHit = (mx: number, my: number, hx: number, hy: number) => {
        const rect = getHandleRect(hx, hy)
        return mx >= rect.x && mx <= rect.x + rect.width && my >= rect.y && my <= rect.y + rect.height
    }

    const hitTestHandles = (mapPos: { x: number, y: number }, element: DrawingElement): ResizeHandleType => {
        const { x, y } = mapPos

        if (element.type === ElementType.RECTANGLE) {
            const r = element as any
            if (checkHandleHit(x, y, r.x, r.y)) return 'tl'
            if (checkHandleHit(x, y, r.x + r.width, r.y)) return 'tr'
            if (checkHandleHit(x, y, r.x, r.y + r.height)) return 'bl'
            if (checkHandleHit(x, y, r.x + r.width, r.y + r.height)) return 'br'
        }
        else if (element.type === ElementType.CIRCLE) {
            const c = element as any
            if (checkHandleHit(x, y, c.x + c.radius, c.y)) return 'radius'
        }
        else if (element.type === ElementType.LINE || element.type === ElementType.ARROW) {
            const l = element as any
            if (checkHandleHit(x, y, l.x1, l.y1)) return 'start'
            if (checkHandleHit(x, y, l.x2, l.y2)) return 'end'
        }
        else if (element.type === ElementType.BRAWLER_ICON) {
            const b = element as BrawlerIcon
            const r = b.size / 2
            if (checkHandleHit(x, y, b.x + r, b.y + r)) return 'resize'
        }

        return null
    }

    const hitTest = (mapPos: { x: number, y: number }) => {
        // Iterate reverse to find top-most
        for (let i = elements.length - 1; i >= 0; i--) {
            const el = elements[i]
            // Simple hit testing - could be improved for lines/rects
            // For now mainly Brawler Icons and maybe center of shapes
            if (el.type === ElementType.BRAWLER_ICON) {
                const icon = el as BrawlerIcon
                const dx = mapPos.x - icon.x
                const dy = mapPos.y - icon.y
                if (dx * dx + dy * dy < (icon.size / 2) * (icon.size / 2)) {
                    return icon.id
                }
            }
            // Add basic hit test for Rect/Circle?
            else if (el.type === ElementType.RECTANGLE) {
                const rect = el as any
                // Handle negative width/height
                const rx = rect.width > 0 ? rect.x : rect.x + rect.width
                const ry = rect.height > 0 ? rect.y : rect.y + rect.height
                const rw = Math.abs(rect.width)
                const rh = Math.abs(rect.height)

                if (mapPos.x >= rx && mapPos.x <= rx + rw &&
                    mapPos.y >= ry && mapPos.y <= ry + rh) {
                    return el.id
                }
            }
            else if (el.type === ElementType.CIRCLE) {
                const circle = el as any
                const dist = Math.sqrt(Math.pow(mapPos.x - circle.x, 2) + Math.pow(mapPos.y - circle.y, 2))
                if (dist <= circle.radius) return el.id
            }
            else if (el.type === ElementType.LINE || el.type === ElementType.ARROW) {
                // Distance to line segment
                const l = el as any
                const A = mapPos.x - l.x1
                const B = mapPos.y - l.y1
                const C = l.x2 - l.x1
                const D = l.y2 - l.y1

                const dot = A * C + B * D
                const len_sq = C * C + D * D
                let param = -1
                if (len_sq !== 0) // in case of 0 length line
                    param = dot / len_sq

                let xx, yy

                if (param < 0) {
                    xx = l.x1
                    yy = l.y1
                } else if (param > 1) {
                    xx = l.x2
                    yy = l.y2
                } else {
                    xx = l.x1 + param * C
                    yy = l.y1 + param * D
                }

                const dx = mapPos.x - xx
                const dy = mapPos.y - yy
                if (Math.sqrt(dx * dx + dy * dy) < 10) return el.id
            }
        }
        return null
    }

    // Interaction Handlers
    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        // Middle mouse or Space+Click or HAND tool = Pan
        if (e.button === 1 || (e.button === 0 && e.shiftKey) || selectedTool === DrawingTool.HAND) {
            setIsPanning(true)
            setLastMousePos({ x: e.clientX, y: e.clientY })
            return
        }

        const mapPos = getMapCoordinates(e.clientX, e.clientY)

        // SELECT Tool
        if (selectedTool === DrawingTool.SELECT) {
            if (selectedElementId) {
                const el = elements.find(e => e.id === selectedElementId)
                if (el) {
                    const handle = hitTestHandles(mapPos, el)
                    if (handle) {
                        setResizeHandle(handle)
                        setIsDraggingElement(true)
                        setDragStartPos(mapPos)
                        return
                    }
                }
            }

            const hitId = hitTest(mapPos)
            if (hitId) {
                setSelectedElementId(hitId)
                setIsDraggingElement(true)
                setDragStartPos(mapPos)
                setResizeHandle(null)
            } else {
                setSelectedElementId(null)
                setResizeHandle(null)
            }
            return
        }

        // BRAWLER PLACEMENT
        if (selectedBrawlerId) {
            const brawlerIcon: BrawlerIcon = {
                id: generateId(),
                type: ElementType.BRAWLER_ICON,
                brawlerId: selectedBrawlerId,
                brawlerName: selectedBrawlerName,
                x: mapPos.x,
                y: mapPos.y,
                size: 60, // Fixed Map Pixels size
                style: { ...currentStyle }
            }
            onElementsChange([...elements, brawlerIcon])
            // AUTO DESELECT
            if (onBrawlerPlaced) onBrawlerPlaced()
            return
        }

        // DRAWING START
        setIsDrawing(true)
        const id = generateId()
        const baseWidth = 10

        if (selectedTool === DrawingTool.PEN) {
            setCurrentElement({
                id,
                type: ElementType.PEN_STROKE,
                points: [mapPos],
                style: { ...currentStyle, strokeWidth: baseWidth }
            } as PenStroke)
        } else if (selectedTool === DrawingTool.ERASER) {
            setCurrentElement({
                id,
                type: ElementType.ERASER_STROKE,
                points: [mapPos],
                style: { ...currentStyle, strokeWidth: baseWidth * 5 }
            } as EraserStroke)
        }
        else if (selectedTool === DrawingTool.RECTANGLE) {
            const style = { ...currentStyle, strokeWidth: baseWidth }
            if (e.ctrlKey) style.fillColor = style.color
            setCurrentElement({
                id, type: ElementType.RECTANGLE,
                x: mapPos.x, y: mapPos.y, width: 0, height: 0, style
            } as any)
        }
        else if (selectedTool === DrawingTool.CIRCLE) {
            const style = { ...currentStyle, strokeWidth: baseWidth }
            if (e.ctrlKey) style.fillColor = style.color
            setCurrentElement({
                id, type: ElementType.CIRCLE,
                x: mapPos.x, y: mapPos.y, radius: 0, style
            } as any)
        }
        else if (selectedTool === DrawingTool.LINE) {
            setCurrentElement({
                id, type: ElementType.LINE,
                x1: mapPos.x, y1: mapPos.y, x2: mapPos.x, y2: mapPos.y,
                style: { ...currentStyle, strokeWidth: baseWidth }
            } as any)
        }
        else if (selectedTool === DrawingTool.ARROW) {
            setCurrentElement({
                id, type: ElementType.ARROW,
                x1: mapPos.x, y1: mapPos.y, x2: mapPos.x, y2: mapPos.y,
                style: { ...currentStyle, strokeWidth: baseWidth }
            } as any)
        }
    }

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (isPanning) {
            setPan(prev => ({
                x: prev.x + (e.clientX - lastMousePos.x),
                y: prev.y + (e.clientY - lastMousePos.y)
            }))
            setLastMousePos({ x: e.clientX, y: e.clientY })
            return
        }

        const mapPos = getMapCoordinates(e.clientX, e.clientY)

        // DRAGGING / RESIZING
        if (isDraggingElement && selectedElementId) {
            onElementsChange(elements.map(el => {
                if (el.id !== selectedElementId) return el

                // RESIZING
                if (resizeHandle) {
                    if (el.type === ElementType.RECTANGLE) {
                        const r = el as any
                        const newRect = { ...r }
                        if (resizeHandle === 'tl') {
                            newRect.width += (newRect.x - mapPos.x)
                            newRect.height += (newRect.y - mapPos.y)
                            newRect.x = mapPos.x
                            newRect.y = mapPos.y
                        } else if (resizeHandle === 'tr') {
                            newRect.width = mapPos.x - newRect.x
                            newRect.height += (newRect.y - mapPos.y)
                            newRect.y = mapPos.y
                        } else if (resizeHandle === 'bl') {
                            newRect.width += (newRect.x - mapPos.x)
                            newRect.x = mapPos.x
                            newRect.height = mapPos.y - newRect.y
                        } else if (resizeHandle === 'br') {
                            newRect.width = mapPos.x - newRect.x
                            newRect.height = mapPos.y - newRect.y
                        }
                        return newRect
                    }
                    else if (el.type === ElementType.CIRCLE) {
                        const c = el as any
                        const r = Math.sqrt(Math.pow(mapPos.x - c.x, 2) + Math.pow(mapPos.y - c.y, 2))
                        return { ...c, radius: r }
                    }
                    else if (el.type === ElementType.LINE || el.type === ElementType.ARROW) {
                        const l = el as any
                        if (resizeHandle === 'start') return { ...l, x1: mapPos.x, y1: mapPos.y }
                        if (resizeHandle === 'end') return { ...l, x2: mapPos.x, y2: mapPos.y }
                    }
                    else if (el.type === ElementType.BRAWLER_ICON) {
                        const b = el as BrawlerIcon
                        const r = Math.max(20, Math.sqrt(Math.pow(mapPos.x - b.x, 2) + Math.pow(mapPos.y - b.y, 2)) * 2)
                        return { ...b, size: r }
                    }
                }
                // MOVING
                else {
                    const dx = mapPos.x - dragStartPos.x
                    const dy = mapPos.y - dragStartPos.y

                    if (el.type === ElementType.BRAWLER_ICON) {
                        const icon = el as BrawlerIcon
                        return { ...icon, x: icon.x + dx, y: icon.y + dy }
                    }
                    else if (el.type === ElementType.RECTANGLE) {
                        const r = el as any
                        return { ...r, x: r.x + dx, y: r.y + dy }
                    }
                    else if (el.type === ElementType.CIRCLE) {
                        const c = el as any
                        return { ...c, x: c.x + dx, y: c.y + dy }
                    }
                    else if (el.type === ElementType.LINE || el.type === ElementType.ARROW) {
                        const l = el as any
                        return { ...l, x1: l.x1 + dx, y1: l.y1 + dy, x2: l.x2 + dx, y2: l.y2 + dy }
                    }
                }
                return el
            }))
            // Reset drag start for standard move to avoid delta accumulation issues if we used absolute positions
            // But here we're doing delta from PREVIOUS frame essentially?
            // Actually, in the code above: x: r.x + dx. r.x is from 'elements' state.
            // If 'elements' updates every frame, then we need to update dragStartPos too.
            if (!resizeHandle) {
                setDragStartPos(mapPos)
            }
            return
        }

        // DRAWING NEW SHAPES
        if (isDrawing && currentElement) {
            if (currentElement.type === ElementType.PEN_STROKE || currentElement.type === ElementType.ERASER_STROKE) {
                const stroke = currentElement as PenStroke | EraserStroke
                setCurrentElement({
                    ...stroke,
                    points: [...stroke.points, mapPos]
                })
            }
            else if (currentElement.type === ElementType.RECTANGLE) {
                const startX = (currentElement as any).x
                const startY = (currentElement as any).y
                setCurrentElement({ ...currentElement, width: mapPos.x - startX, height: mapPos.y - startY } as any)
            }
            else if (currentElement.type === ElementType.CIRCLE) {
                const startX = (currentElement as any).x
                const startY = (currentElement as any).y
                const r = Math.sqrt(Math.pow(mapPos.x - startX, 2) + Math.pow(mapPos.y - startY, 2))
                setCurrentElement({ ...currentElement, radius: r } as any)
            }
            else if (currentElement.type === ElementType.LINE || currentElement.type === ElementType.ARROW) {
                setCurrentElement({ ...currentElement, x2: mapPos.x, y2: mapPos.y } as any)
            }
        }
    }

    const handleMouseUp = () => {
        setIsPanning(false)
        setIsDraggingElement(false)
        setResizeHandle(null)
        if (isDrawing && currentElement) {
            onElementsChange([...elements, currentElement])
            setCurrentElement(null)
            setIsDrawing(false)
        }
    }

    // Zoom Utils
    const handleZoomChange = (newZoomRaw: number, centerX: number, centerY: number) => {
        const newZoom = Math.min(Math.max(newZoomRaw, 0.5), 5)
        setPan(prev => ({
            x: centerX - ((centerX - prev.x) / zoom) * newZoom,
            y: centerY - ((centerY - prev.y) / zoom) * newZoom
        }))
        setZoom(newZoom)
    }

    const handleZoomIn = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        handleZoomChange(zoom * 1.2, canvas.width / 2, canvas.height / 2)
    }

    const handleZoomOut = () => {
        const canvas = canvasRef.current
        if (!canvas) return
        handleZoomChange(zoom / 1.2, canvas.width / 2, canvas.height / 2)
    }

    // Zoom Fixed Center (Wheel)
    const handleWheel = useCallback((e: WheelEvent) => {
        e.preventDefault()
        const canvas = canvasRef.current
        if (!canvas) return

        const delta = e.deltaY > 0 ? 0.9 : 1.1
        const newZoom = Math.min(Math.max(zoom * delta, 0.5), 5)
        const centerX = canvas.width / 2
        const centerY = canvas.height / 2

        setPan(prev => ({
            x: centerX - ((centerX - prev.x) / zoom) * newZoom,
            y: centerY - ((centerY - prev.y) / zoom) * newZoom
        }))
        setZoom(newZoom)
    }, [zoom])

    // Bind Wheel
    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        canvas.addEventListener('wheel', handleWheel, { passive: false })
        return () => canvas.removeEventListener('wheel', handleWheel)
    }, [handleWheel])

    // Delete Key
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElementId) {
                onElementsChange(elements.filter(el => el.id !== selectedElementId))
                setSelectedElementId(null)
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [selectedElementId, elements, onElementsChange])

    const handleResetView = () => {
        setZoom(1)
        setPan({ x: 0, y: 0 })
    }

    return (
        <div ref={containerRef} className={`relative w-full h-full overflow-hidden bg-black/40 border border-white/10 rounded-xl ${isFullscreen ? 'fixed inset-0 z-50 rounded-none border-0' : ''}`}>
            <canvas
                ref={canvasRef}
                className={`block w-full h-full touch-none select-none 
                    ${selectedTool === DrawingTool.SELECT ? (resizeHandle ? 'cursor-move' : 'cursor-default') :
                        selectedTool === DrawingTool.HAND || isPanning ? 'cursor-grab active:cursor-grabbing' :
                            'cursor-crosshair'}`}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
            />

            {/* Zoom Controls */}
            <div className={`absolute ${isFullscreen ? 'bottom-8 right-8' : 'bottom-3 right-3'} flex flex-col gap-1.5 z-[60]`}>
                <button
                    type="button"
                    onClick={handleZoomIn}
                    className="p-2 bg-[#0c1017]/90 backdrop-blur-md border border-white/15 rounded-lg text-gray-300 hover:text-white hover:border-white/30 transition-all"
                    title="Zoom in"
                >
                    <ZoomIn className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={handleZoomOut}
                    className="p-2 bg-[#0c1017]/90 backdrop-blur-md border border-white/15 rounded-lg text-gray-300 hover:text-white hover:border-white/30 transition-all"
                    title="Zoom out"
                >
                    <ZoomOut className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={handleResetView}
                    className="p-2 bg-[#0c1017]/90 backdrop-blur-md border border-white/15 rounded-lg text-gray-300 hover:text-white hover:border-white/30 transition-all"
                    title="Reset view"
                >
                    <RotateCcw className="w-4 h-4" />
                </button>
            </div>

            {isFullscreen && onToggleFullscreen && (
                <button
                    type="button"
                    onClick={onToggleFullscreen}
                    className="absolute top-4 right-4 p-2.5 bg-[#0c1017]/90 backdrop-blur-md border border-white/15 rounded-xl text-white hover:bg-white/10 transition-all z-[60]"
                    title="Exit fullscreen (Esc)"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            )}
        </div>
    )
}

// update v1.1
