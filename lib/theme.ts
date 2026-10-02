// lib/theme.ts

export const THEME_COLORS = {
    blue: { primary: '#3b82f6', secondary: '#1d4ed8', tertiary: '#1e3a8a', bg: '#eff6ff' },
    green: { primary: '#22c55e', secondary: '#15803d', tertiary: '#064e3b', bg: '#f0fdf4' },
    purple: { primary: '#a855f7', secondary: '#7e22ce', tertiary: '#581c87', bg: '#faf5ff' },
    red: { primary: '#ef4444', secondary: '#b91c1c', tertiary: '#7f1d1d', bg: '#fef2f2' },
    orange: { primary: '#f97316', secondary: '#c2410c', tertiary: '#7c2d12', bg: '#fff7ed' },
    teal: { primary: '#14b8a6', secondary: '#0f766e', tertiary: '#134e4a', bg: '#f0fdfa' },
    yellow: { primary: '#facc15', secondary: '#a16207', tertiary: '#713f12', bg: '#fefce8' },
    white: { primary: '#ffffff', secondary: '#94a3b8', tertiary: '#64748b', bg: '#f8fafc' },
}

export type ThemeScheme = keyof typeof THEME_COLORS

export const getThemeColors = (scheme: string) => {
    return THEME_COLORS[scheme as ThemeScheme] || THEME_COLORS.blue
}

// update v1.1
