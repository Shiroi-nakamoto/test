// lib/dashboardState.ts
// Persistencia centralizada del estado de todos los dashboards en localStorage
// con auto-reset automático tras inactividad (2 horas por defecto).

export const DASHBOARD_INACTIVITY_TTL_MS = 2 * 60 * 60 * 1000; // 2 horas de inactividad

const PREFIX = "lune_dash_";
const LAST_ACTIVITY_KEY = "lune_dash_last_activity";

interface StoredEnvelope<T> {
  savedAt: number;
  data: T;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/**
 * Comprueba si ha pasado demasiado tiempo de inactividad global.
 * Si expiró, limpia TODOS los estados guardados de dashboards para empezar limpio.
 */
function checkAndPurgeIfExpired(): boolean {
  if (!isBrowser()) return false;
  try {
    const rawLast = window.localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!rawLast) return false;
    const lastTs = Number(rawLast);
    if (!Number.isFinite(lastTs)) return false;

    if (Date.now() - lastTs > DASHBOARD_INACTIVITY_TTL_MS) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(PREFIX)) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      window.localStorage.removeItem(LAST_ACTIVITY_KEY);
      return true;
    }
  } catch {
    // Ignore storage quota/access errors
  }
  return false;
}

export function touchDashboardActivity(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
  } catch {
    // Ignore
  }
}

export function loadDashboardState<T>(key: string): T | null {
  if (!isBrowser()) return null;
  try {
    if (checkAndPurgeIfExpired()) return null;

    const raw = window.localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as StoredEnvelope<T>;
    if (!parsed || typeof parsed.savedAt !== "number" || !("data" in parsed)) {
      window.localStorage.removeItem(`${PREFIX}${key}`);
      return null;
    }

    if (Date.now() - parsed.savedAt > DASHBOARD_INACTIVITY_TTL_MS) {
      window.localStorage.removeItem(`${PREFIX}${key}`);
      return null;
    }

    touchDashboardActivity();
    return parsed.data;
  } catch {
    return null;
  }
}

export function saveDashboardState<T>(key: string, data: T): void {
  if (!isBrowser()) return;
  try {
    const now = Date.now();
    const envelope: StoredEnvelope<T> = {
      savedAt: now,
      data,
    };
    window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(envelope));
    window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
  } catch {
    // Ignore quota errors
  }
}

export function clearDashboardState(key: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(`${PREFIX}${key}`);
  } catch {
    // Ignore
  }
}
