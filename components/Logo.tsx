'use client'

import React from 'react'

export default function Logo({ className = '', animate = false }: { className?: string; animate?: boolean }) {
    return (
        <svg
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
        >
            {/* Outer Circle/Ring */}
            <circle
                cx="50"
                cy="50"
                r="48"
                stroke="currentColor"
                strokeWidth="0.5"
                strokeDasharray="4 4"
                className={animate ? 'animate-spin-slow' : ''}
                style={{ opacity: 0.3 }}
            />

            {/* Main Stylized L */}
            <path
                d="M35 25V75H65"
                stroke="url(#logo-gradient)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />

            {/* Decorative dots/elements for "Analysis" feel */}
            <circle cx="70" cy="75" r="4" fill="var(--color-secondary)" />
            <path d="M45 40L55 40" stroke="var(--color-primary)" strokeWidth="2" strokeLinecap="round" />
            <path d="M45 50L60 50" stroke="var(--color-primary)" strokeWidth="2" strokeLinecap="round" />

            <defs>
                <linearGradient id="logo-gradient" x1="35" y1="25" x2="65" y2="75" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--color-primary)" />
                    <stop offset="1" stopColor="var(--color-secondary)" />
                </linearGradient>
            </defs>
        </svg>
    )
}

// update v1.1
