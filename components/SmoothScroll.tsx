'use client'

import { useEffect, useRef } from 'react'
import Lenis from '@studio-freight/lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

export default function SmoothScroll({ children }: { children: React.ReactNode }) {
    const lenisRef = useRef<Lenis | null>(null)

    useEffect(() => {
        // Register GSAP plugins
        gsap.registerPlugin(ScrollTrigger)

        // Initialize Lenis
        const lenis = new Lenis({
            duration: 1.2, // Smoother for snapping
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            orientation: 'vertical',
            gestureOrientation: 'vertical',
            smoothWheel: true,
            wheelMultiplier: 1.1, // Softer
            touchMultiplier: 2,
            infinite: false,
        })

        lenisRef.current = lenis

        // Sync ScrollTrigger with Lenis
        lenis.on('scroll', ScrollTrigger.update)

        const rafTick = (time: number) => {
            lenis.raf(time * 1000)
        }
        gsap.ticker.add(rafTick)

        gsap.ticker.lagSmoothing(0)

        /* 
        // Implement Scroll Snapping - Disabled as it interferes with free scrolling on dashboard pages
        const sections = gsap.utils.toArray('.reveal-section')
        if (sections.length > 0) {
            ScrollTrigger.create({
                start: 0,
                end: 'max',
                snap: {
                    snapTo: 1 / (sections.length), // Snap to section intervals
                    duration: { min: 0.2, max: 0.8 },
                    delay: 0.1,
                    ease: 'power3.inOut'
                }
            })
        }
        */

        // Set global GSAP defaults
        gsap.defaults({
            ease: 'power4.out',
            duration: 1,
        })

        return () => {
            gsap.ticker.remove(rafTick)
            lenis.destroy()
            lenisRef.current = null
        }
    }, [])

    return <>{children}</>
}

// update v1.1
