import { supabaseOld as supabase } from './supabaseClient';

export type AccessLevel = 0 | 1 | 2 | 3;

export const ACCESS_COOKIE_NAME = 'lune_access_code';

export interface AccessInfo {
    level: AccessLevel;
    owner?: string;
    error?: string;
}

/**
 * Validates an access code (and optionally the owner name) against access_registry.
 * When `owner` is provided (login), both must match.
 * When only `code` is provided (middleware / session restore), only the code is checked.
 */
export async function getAccessLevelFromCode(code: string, owner?: string): Promise<AccessInfo> {
    console.log('[Auth] Attempting login. Code:', code, 'Owner:', owner);
    console.log('[Auth] Querying Supabase URL:', (supabase as any).supabaseUrl || (supabase as any).auth?.api?.headers?.Link);
    
    let query = supabase
        .from('access_registry')
        .select('level, owner')
        .eq('code', code);

    if (owner) {
        query = query.ilike('owner', owner.trim());
    }

    const { data, error } = await query.single();
    
    console.log('[Auth] Database response:', { data, error });

    if (error || !data) {
        return { level: 0, error: error?.message || 'Invalid code or username.' };
    }

    return { level: data.level as AccessLevel, owner: data.owner ?? undefined };
}

export async function isValidCode(code: string): Promise<boolean> {
    const { data } = await supabase
        .from('access_registry')
        .select('code')
        .eq('code', code)
        .single();
    return !!data;
}

export function setAccessSession(code: string, owner: string, level: AccessLevel) {
    if (typeof window !== 'undefined') {
        const expires = new Date();
        expires.setDate(expires.getDate() + 30);
        // Store as "code|owner|level" — pipe separator
        const value = encodeURIComponent(code + '|' + owner + '|' + level);
        document.cookie = `${ACCESS_COOKIE_NAME}=${value}; expires=${expires.toUTCString()}; path=/`;
    }
}

export function clearAccessSession() {
    if (typeof window !== 'undefined') {
        document.cookie = `${ACCESS_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
    }
}

export function getStoredSession(): { code: string; owner: string; level?: AccessLevel } | null {
    if (typeof window === 'undefined') return null;
    const name = ACCESS_COOKIE_NAME + '=';
    const decodedCookie = decodeURIComponent(document.cookie);
    const ca = decodedCookie.split(';');
    for (let i = 0; i < ca.length; i++) {
        const c = ca[i].trim();
        if (c.indexOf(name) === 0) {
            const raw = decodeURIComponent(c.substring(name.length));
            const parts = raw.split('|');
            if (parts.length >= 3) {
                return { code: parts[0], owner: parts[1], level: parseInt(parts[2], 10) as AccessLevel };
            } else if (parts.length === 2) {
                return { code: parts[0], owner: parts[1] };
            }
            // Legacy cookie (code only)
            return { code: raw, owner: '' };
        }
    }
    return null;
}

// Kept for middleware compatibility
export function getStoredCode(): string | null {
    const session = getStoredSession();
    return session ? session.code : null;
}

// update v1.1
