'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
    AccessLevel,
    getAccessLevelFromCode,
    getStoredSession,
    clearAccessSession,
    setAccessSession,
} from '../lib/auth';
import { useRouter, usePathname } from 'next/navigation';

interface AuthContextType {
    accessLevel: AccessLevel;
    owner: string;
    login: (code: string, owner: string) => Promise<{ success: boolean; error?: string }>;
    logout: () => void;
    isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [accessLevel, setAccessLevel] = useState<AccessLevel>(0);
    const [owner, setOwner] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname();

    // On mount: restore session from cookie
    useEffect(() => {
        const checkAuth = async () => {
            const session = getStoredSession();
            if (session?.code) {
                // Fast path: if level is already stored in the cookie, trust it to avoid a DB round-trip on startup
                if (typeof session.level === 'number' && session.level > 0) {
                    setAccessLevel(session.level);
                    setOwner(session.owner || '');
                } else {
                    // Legacy cookie without level: validate once against DB, then persist the expanded session format
                    const { level, owner: dbOwner } = await getAccessLevelFromCode(session.code);
                    if (level > 0) {
                        setAccessLevel(level);
                        const resolvedOwner = dbOwner || session.owner || '';
                        setOwner(resolvedOwner);
                        setAccessSession(session.code, resolvedOwner, level);
                    } else {
                        clearAccessSession();
                    }
                }
            }
            setIsLoading(false);
        };
        checkAuth();
    }, []);

    const login = async (code: string, ownerInput: string): Promise<{ success: boolean; error?: string }> => {
        // Validate both code AND owner against the DB
        const { level, error, owner: dbOwner } = await getAccessLevelFromCode(code, ownerInput);

        if (level > 0) {
            const resolvedOwner = dbOwner || ownerInput;
            setAccessLevel(level);
            setOwner(resolvedOwner);
            setAccessSession(code, resolvedOwner, level);
            return { success: true };
        }
        return { success: false, error: error || 'Code ou nom d\'utilisateur invalide.' };
    };

    const logout = () => {
        setAccessLevel(0);
        setOwner('');
        clearAccessSession();
        router.push('/access');
    };

    // Secondary protection: redirect to /access if not authenticated
    useEffect(() => {
        if (!isLoading) {
            if (accessLevel === 0 && pathname !== '/access') {
                router.push('/access');
            } else if (accessLevel === 1) {
                const allowedPaths = ['/', '/dashboard', '/maps', '/brawlers', '/teams'];
                const isAllowed = allowedPaths.some(
                    (path) => pathname === path || pathname.startsWith(path + '/')
                );
                if (!isAllowed) {
                    router.push('/');
                }
            }
        }
    }, [accessLevel, isLoading, pathname, router]);

    return (
        <AuthContext.Provider value={{ accessLevel, owner, login, logout, isLoading }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

// update v1.1
