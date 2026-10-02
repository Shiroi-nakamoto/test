export enum DrawingTool {
    PEN = 'pen',
    ERASER = 'eraser',
    RECTANGLE = 'rectangle',
    CIRCLE = 'circle',
    LINE = 'line',
    ARROW = 'arrow',
    SELECT = 'select',
    HAND = 'hand'
}

export interface Point {
    x: number
    y: number
}

export interface DrawingStyle {
    color: string
    strokeWidth: number
    fillColor?: string
    opacity?: number
}

export enum ElementType {
    PEN_STROKE = 'pen_stroke',
    RECTANGLE = 'rectangle',
    CIRCLE = 'circle',
    LINE = 'line',
    ARROW = 'arrow',
    ERASER_STROKE = 'eraser_stroke',
    BRAWLER_ICON = 'brawler_icon',
    HAND = 'hand'
}

export interface BaseDrawingElement {
    id: string
    type: ElementType
    style: DrawingStyle
}

export interface PenStroke extends BaseDrawingElement {
    type: ElementType.PEN_STROKE
    points: Point[]
}

export interface EraserStroke extends BaseDrawingElement {
    type: ElementType.ERASER_STROKE
    points: Point[]
}

export interface Rectangle extends BaseDrawingElement {
    type: ElementType.RECTANGLE
    x: number
    y: number
    width: number
    height: number
    filled?: boolean
}

export interface Circle extends BaseDrawingElement {
    type: ElementType.CIRCLE
    x: number
    y: number
    radius: number
    filled?: boolean
}

export interface Line extends BaseDrawingElement {
    type: ElementType.LINE
    startX: number
    startY: number
    endX: number
    endY: number
}

export interface Arrow extends BaseDrawingElement {
    type: ElementType.ARROW
    startX: number
    startY: number
    endX: number
    endY: number
    arrowSize?: number
}

export interface BrawlerIcon extends BaseDrawingElement {
    type: ElementType.BRAWLER_ICON
    brawlerId: number
    brawlerName: string
    x: number
    y: number
    size: number
}

export type DrawingElement =
    | PenStroke
    | EraserStroke
    | Rectangle
    | Circle
    | Line
    | Arrow
    | BrawlerIcon

export interface CanvasState {
    elements: DrawingElement[]
    selectedTool: DrawingTool
    currentStyle: DrawingStyle
    zoom: number
    panX: number
    panY: number
}

export interface SavedPlan {
    id: string
    name: string
    mapId: string
    mapName: string
    createdAt: string
    updatedAt: string
    elements: DrawingElement[]
    thumbnail?: string
}

export interface CanvasHistory {
    past: DrawingElement[][]
    present: DrawingElement[]
    future: DrawingElement[][]
}

// update v1.1
