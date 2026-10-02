import { supabaseOld as supabase } from './supabaseClient'
import { getStoredCode, getStoredSession } from './auth'

export interface BSlot {
  brawlerId: number | null
  brawlerName: string
  note?: string
  alts?: { brawlerId: number | null; brawlerName: string; note?: string }[]
  separator?: string
}

export interface Scenario {
  id: string
  label: string
  probability?: 'likely' | 'possible' | 'unlikely'
  ourPicksCondition?: BSlot[]
  opponentPicks: BSlot[]
  ourAnswers: BSlot[]
}

export interface PrepSide {
  bans: BSlot[]
  firstPickOptions: BSlot[]
  scenarios: Scenario[]
  generalNote: string
}

export interface LegacyPrepEntry {
  id: string
  name: string
  mapName: string
  mapMode: string
  pickOrder?: 'FP' | 'LP'
  bans?: BSlot[]
  firstPickOptions?: BSlot[]
  scenarios?: Scenario[]
  generalNote?: string
  createdAt: string
  updatedAt: string
}

export interface PrepEntry {
  id: string
  name: string
  mapName: string
  mapMode: string
  fp: PrepSide
  lp: PrepSide
  createdAt: string
  updatedAt: string
}

export interface PrepFolder {
  id: string
  name: string
  color: string
  parentId: string | null
  createdAt: string
  entryIds: string[]
}

export interface PrepData {
  entries: PrepEntry[]
  folders: PrepFolder[]
  deletedEntries?: (PrepEntry & { deletedAt: string })[]
  savedAt?: string
}

// ─── Stable localStorage key (NEVER change this key) ──────────────────────────
const LS_KEY = 'bsanalysis_prep_data_v1'

function getUserCode(): string | null {
  return getStoredCode()
}

// ─── localStorage helpers ────────────────────────────────────────────────────

function createEmptySide(): PrepSide {
  return { bans: [], firstPickOptions: [], scenarios: [], generalNote: '' }
}

function processLoadedData(rawObj: any): PrepData {
  if (!rawObj || !rawObj.entries || !rawObj.folders) return { entries: [], folders: [] }
  let data = rawObj as PrepData

  // 1. Convert legacy schema to new schema (add fp/lp)
  const migratedEntries = data.entries.map((e: any) => {
    if (e.fp && e.lp) return e as PrepEntry
    const legacy = e as LegacyPrepEntry
    const side: PrepSide = {
      bans: legacy.bans || [],
      firstPickOptions: legacy.firstPickOptions || [],
      scenarios: legacy.scenarios || [],
      generalNote: legacy.generalNote || ''
    }
    const empty = createEmptySide()
    return {
      id: legacy.id, name: legacy.name, mapName: legacy.mapName, mapMode: legacy.mapMode,
      fp: legacy.pickOrder === 'FP' ? side : empty,
      lp: legacy.pickOrder === 'LP' ? side : empty,
      createdAt: legacy.createdAt, updatedAt: legacy.updatedAt
    } as PrepEntry
  })

  // 2. Consolidate same name + map into single entry
  const finalFolders = [...data.folders]
  const finalEntries: typeof migratedEntries = []
  
  // We group by "folderId-name-mapName"
  const getFolderFor = (eid: string) => finalFolders.find(f => f.entryIds.includes(eid))?.id || 'unorg'
  const groups: Record<string, typeof migratedEntries> = {}
  
  for (const e of migratedEntries) {
    const k = `${getFolderFor(e.id)}::${e.name}::${e.mapName}`
    if (!groups[k]) groups[k] = []
    groups[k].push(e)
  }

  for (const k in groups) {
    const arr = groups[k]
    if (arr.length === 1) {
      finalEntries.push(arr[0])
    } else {
      // Merge multiple entries! We take FP from one, LP from the other, etc.
      const base = arr[0]
      const merged: PrepEntry = { ...base, fp: createEmptySide(), lp: createEmptySide() }
      
      for (const item of arr) {
        if (item.fp.bans.length > 0 || item.fp.scenarios.length > 0 || item.fp.generalNote) merged.fp = item.fp
        if (item.lp.bans.length > 0 || item.lp.scenarios.length > 0 || item.lp.generalNote) merged.lp = item.lp
        // update folder references: remove item.id, keep merged.id
        if (item.id !== merged.id) {
          finalFolders.forEach(f => {
            if (f.entryIds.includes(item.id)) f.entryIds = f.entryIds.filter(id => id !== item.id)
            if (!f.entryIds.includes(merged.id)) f.entryIds.push(merged.id)
          })
        }
      }
      finalEntries.push(merged)
    }
  }

  return { ...data, entries: finalEntries, folders: finalFolders, deletedEntries: data.deletedEntries || [] }
}

export function loadFromLocalStorage(): PrepData {
  if (typeof window === 'undefined') return { entries: [], folders: [] }
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return { entries: [], folders: [] }
    const obj = JSON.parse(raw)
    return processLoadedData(obj)
  } catch {
    return { entries: [], folders: [] }
  }
}

export function saveToLocalStorage(data: PrepData): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }))
  } catch (e) {
    console.warn('localStorage save failed:', e)
  }
}

// ─── Supabase helpers (optional, graceful degradation) ───────────────────────

async function loadFromSupabase(): Promise<PrepData | null> {
  const code = getUserCode()
  if (!code) return null
  try {
    const { data, error } = await supabase
      .from('user_prep_notes')
      .select('data, updated_at')
      .eq('user_code', code)
      .single()
    if (error || !data) return null
    return processLoadedData(JSON.parse(data.data))
  } catch {
    return null
  }
}

async function saveToSupabase(prepData: PrepData): Promise<void> {
  const code = getUserCode()
  if (!code) return

  // Enforce read-only for access level 2 or lower
  const session = getStoredSession()
  if (session && typeof session.level === 'number' && session.level <= 2) {
    console.warn('Supabase save bypassed: user is read-only (level <= 2)')
    return
  }

  try {
    await supabase
      .from('user_prep_notes')
      .upsert({
        user_code: code,
        data: JSON.stringify(prepData),
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_code' })
  } catch (e) {
    console.warn('Supabase save failed (data still in localStorage):', e)
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Load prep data: localStorage first (instant), then sync with Supabase.
 * Returns localStorage data immediately, calls onCloudSync if cloud data is different.
 */
export async function loadPrepData(): Promise<PrepData> {
  // 0. Ensure migration from old keys
  migrateOldData()

  // 1. Load from localStorage immediately
  const local = loadFromLocalStorage()

  // 2. Try Supabase in background — if it has data and local is empty, use cloud
  try {
    const cloud = await loadFromSupabase()
    if (cloud && cloud.entries) {
      const cloudNewer = cloud.savedAt && local.savedAt && cloud.savedAt > local.savedAt
      const localEmpty = local.entries.length === 0 && local.folders.length === 0
      if (localEmpty || cloudNewer) {
        // Cloud has more recent data — use it and update localStorage
        saveToLocalStorage(cloud)
        return cloud
      }
    }
  } catch {
    // Supabase unavailable — localStorage is fine
  }

  return local
}

/**
 * Save prep data: localStorage synchronously (instant) + Supabase async.
 */
export async function savePrepData(prepData: PrepData): Promise<void> {
  const withTimestamp = { ...prepData, savedAt: new Date().toISOString() }
  // 1. Always save to localStorage first (instant, no network needed)
  saveToLocalStorage(withTimestamp)
  // 2. Try Supabase async (don't await, don't block UI)
  saveToSupabase(withTimestamp).catch(() => {})
}

/**
 * Migrate old localStorage keys from previous versions.
 * Call once on mount.
 */
export function migrateOldData(): void {
  if (typeof window === 'undefined') return
  const current = loadFromLocalStorage()
  if (current.entries.length > 0 || current.folders.length > 0) return // already migrated

  // Check old keys from previous versions
  const oldKeys = [
    { entries: 'prep_entries_v4', folders: 'prep_folders_v4' },
    { entries: 'prep_entries_v3', folders: 'prep_folders_v3' },
    { entries: 'prep_entries', folders: 'prep_folders' },
  ]
  for (const k of oldKeys) {
    try {
      const rawE = localStorage.getItem(k.entries)
      const rawF = localStorage.getItem(k.folders)
      if (rawE) {
        const entries = JSON.parse(rawE) as PrepEntry[]
        const folders = rawF ? JSON.parse(rawF) as PrepFolder[] : []
        if (entries.length > 0) {
          saveToLocalStorage({ entries, folders })
          console.log(`[prep] Migrated ${entries.length} entries from ${k.entries}`)
          return
        }
      }
    } catch { /* skip */ }
  }
}

// update v1.1
