"use client"
import { useLayoutEffect, useRef, useState, useEffect } from "react"
import { gsap } from "gsap"

// ─── MOON PHASE DRAWING ────────────────────────────────
// phase: 0 = new moon (dark), 0.5 = full moon, 1 = new moon
function drawMoonPhase(
    ctx: CanvasRenderingContext2D,
    cx: number, cy: number, r: number,
    phase: number,
    craters: { a: number; d: number; cr: number }[]
) {
    ctx.save()

    // 1. Bright moon surface
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    const grad = ctx.createRadialGradient(
        cx - r * 0.15, cy - r * 0.2, r * 0.05,
        cx + r * 0.05, cy + r * 0.05, r
    )
    grad.addColorStop(0, "#f4f4fa")
    grad.addColorStop(0.25, "#e6e6f0")
    grad.addColorStop(0.55, "#d0d0de")
    grad.addColorStop(0.8, "#b8b8ca")
    grad.addColorStop(1, "#9a9ab0")
    ctx.fillStyle = grad
    ctx.fill()

    // 2. Crater details (deterministic, passed in)
    ctx.globalAlpha = 0.12
    for (const c of craters) {
        const crX = cx + Math.cos(c.a) * c.d * r
        const crY = cy + Math.sin(c.a) * c.d * r
        const crR = c.cr * r

        // Crater shadow
        ctx.beginPath()
        ctx.arc(crX, crY, crR, 0, Math.PI * 2)
        ctx.fillStyle = "#85859a"
        ctx.fill()

        // Crater highlight rim
        ctx.beginPath()
        ctx.arc(crX - crR * 0.2, crY - crR * 0.2, crR * 0.7, 0, Math.PI * 2)
        ctx.fillStyle = "#b0b0c4"
        ctx.fill()
    }
    ctx.globalAlpha = 1

    // 3. Mare (dark patches) for realism
    ctx.globalAlpha = 0.08
    ctx.beginPath()
    ctx.ellipse(cx - r * 0.2, cy - r * 0.1, r * 0.35, r * 0.25, -0.3, 0, Math.PI * 2)
    ctx.fillStyle = "#606078"
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(cx + r * 0.15, cy + r * 0.25, r * 0.2, r * 0.15, 0.5, 0, Math.PI * 2)
    ctx.fillStyle = "#606078"
    ctx.fill()
    ctx.globalAlpha = 1

    // 4. Shadow overlay based on phase
    const theta = phase * 2 * Math.PI
    const cosTheta = Math.cos(theta)
    const tx = Math.abs(cosTheta) * r

    // Near new moon: full shadow
    if (phase <= 0.02 || phase >= 0.98) {
        ctx.beginPath()
        ctx.arc(cx, cy, r + 0.5, 0, Math.PI * 2)
        ctx.fillStyle = "rgba(2, 2, 12, 0.96)"
        ctx.fill()
    }
    // Near full moon: skip shadow
    else if (Math.abs(phase - 0.5) > 0.02) {
        ctx.beginPath()

        if (phase <= 0.5) {
            // Waxing: shadow on left
            ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, true)
            ctx.ellipse(cx, cy, tx || 0.1, r, 0, Math.PI / 2, -Math.PI / 2, cosTheta >= 0 ? false : true)
        } else {
            // Waning: shadow on right
            ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, false)
            ctx.ellipse(cx, cy, tx || 0.1, r, 0, Math.PI / 2, -Math.PI / 2, cosTheta >= 0 ? true : false)
        }

        // Shadow with soft edge gradient
        const shadowGrad = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.05)
        shadowGrad.addColorStop(0, "rgba(2, 2, 12, 0.94)")
        shadowGrad.addColorStop(1, "rgba(5, 5, 18, 0.97)")
        ctx.fillStyle = shadowGrad
        ctx.fill()
    }

    // 5. Subtle atmosphere rim
    ctx.beginPath()
    ctx.arc(cx, cy, r + 1, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(160, 180, 255, ${0.08 + Math.sin(phase * Math.PI) * 0.12})`
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.restore()
}

// ─── STAR DATA TYPE ─────────────────────────────────────
interface Star {
    x: number
    y: number
    r: number
    opacity: number
    twinkleSpeed: number
    twinkleOffset: number
    bright: boolean
}

// ─── COMPONENT ──────────────────────────────────────────
export default function HeroIntro() {
    const containerRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const [introDone, setIntroDone] = useState(false)

    // Animation state driven by GSAP
    const stateRef = useRef({ progress: 0, containerOpacity: 1 })

    // Pre-computed data (generated once, stable across renders)
    const starsRef = useRef<Star[]>([])
    const cratersRef = useRef<{ a: number; d: number; cr: number }[]>([])

    // Generate stars + craters once on mount
    useEffect(() => {
        const stars: Star[] = []
        for (let i = 0; i < 900; i++) {
            stars.push({
                x: Math.random(),
                y: Math.random(),
                r: Math.random() * 1.2 + 0.2,
                opacity: Math.random() * 0.55 + 0.25,
                twinkleSpeed: 1.5 + Math.random() * 3,
                twinkleOffset: Math.random() * Math.PI * 2,
                bright: false,
            })
        }
        for (let i = 0; i < 18; i++) {
            stars.push({
                x: Math.random(),
                y: Math.random(),
                r: Math.random() * 1.8 + 1.2,
                opacity: 0.85,
                twinkleSpeed: 1 + Math.random() * 2,
                twinkleOffset: Math.random() * Math.PI * 2,
                bright: true,
            })
        }
        starsRef.current = stars

        // Deterministic craters
        const craters = []
        const craterSeeds = [
            { a: 0.8, d: 0.35, cr: 0.09 },
            { a: 2.1, d: 0.5, cr: 0.07 },
            { a: 3.5, d: 0.25, cr: 0.11 },
            { a: 4.2, d: 0.6, cr: 0.06 },
            { a: 5.0, d: 0.4, cr: 0.08 },
            { a: 1.4, d: 0.65, cr: 0.05 },
            { a: 0.3, d: 0.55, cr: 0.04 },
            { a: 5.8, d: 0.3, cr: 0.06 },
            { a: 2.8, d: 0.7, cr: 0.04 },
            { a: 4.8, d: 0.2, cr: 0.07 },
        ]
        cratersRef.current = craterSeeds
    }, [])

    useLayoutEffect(() => {
        const canvas = canvasRef.current
        const container = containerRef.current
        if (!canvas || !container) return

        const ctx = canvas.getContext("2d", { alpha: false })
        if (!ctx) return

        let w = 0, h = 0
        const resize = () => {
            w = window.innerWidth
            h = window.innerHeight
            canvas.width = w * Math.min(window.devicePixelRatio, 2)
            canvas.height = h * Math.min(window.devicePixelRatio, 2)
            canvas.style.width = w + "px"
            canvas.style.height = h + "px"
            ctx.scale(Math.min(window.devicePixelRatio, 2), Math.min(window.devicePixelRatio, 2))
        }
        resize()
        window.addEventListener("resize", resize)

        // Render loop
        let rafId = 0
        let startTime = performance.now()

        const render = (now: number) => {
            rafId = requestAnimationFrame(render)
            const elapsed = (now - startTime) / 1000
            const state = stateRef.current
            const progress = state.progress

            ctx.save()
            ctx.clearRect(0, 0, w, h)

            // ─── BACKGROUND ─────────────────────────────
            const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.25, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75)
            bgGrad.addColorStop(0, "#0c0c22")
            bgGrad.addColorStop(0.4, "#060612")
            bgGrad.addColorStop(1, "#010104")
            ctx.fillStyle = bgGrad
            ctx.fillRect(0, 0, w, h)

            // ─── NEBULA GLOW ────────────────────────────
            const neb1 = ctx.createRadialGradient(w * 0.2, h * 0.3, 0, w * 0.2, h * 0.3, w * 0.35)
            neb1.addColorStop(0, "rgba(50, 30, 90, 0.13)")
            neb1.addColorStop(1, "rgba(50, 30, 90, 0)")
            ctx.fillStyle = neb1
            ctx.fillRect(0, 0, w, h)

            const neb2 = ctx.createRadialGradient(w * 0.8, h * 0.55, 0, w * 0.8, h * 0.55, w * 0.28)
            neb2.addColorStop(0, "rgba(20, 40, 90, 0.1)")
            neb2.addColorStop(1, "rgba(20, 40, 90, 0)")
            ctx.fillStyle = neb2
            ctx.fillRect(0, 0, w, h)

            // ─── STARS ──────────────────────────────────
            for (const star of starsRef.current) {
                const sx = star.x * w
                const sy = star.y * h
                const twinkle = 0.5 + 0.5 * Math.sin(elapsed * star.twinkleSpeed + star.twinkleOffset)
                const alpha = star.opacity * (0.6 + 0.4 * twinkle)

                if (star.bright) {
                    ctx.beginPath()
                    ctx.arc(sx, sy, star.r * 3.5, 0, Math.PI * 2)
                    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, star.r * 3.5)
                    sg.addColorStop(0, `rgba(190, 210, 255, ${alpha * 0.3})`)
                    sg.addColorStop(1, "rgba(190, 210, 255, 0)")
                    ctx.fillStyle = sg
                    ctx.fill()
                }

                ctx.beginPath()
                ctx.arc(sx, sy, star.r, 0, Math.PI * 2)
                ctx.fillStyle = `rgba(210, 220, 255, ${alpha})`
                ctx.fill()
            }

            // ─── MOON ───────────────────────────────────
            const moonRadius = Math.min(w, h) * 0.07

            // Arc trajectory: bottom-left → top-center → bottom-right
            const padX = w * 0.12
            const startX = padX
            const endX = w - padX
            const baseY = h * 0.88
            const peakY = h * 0.15

            const moonX = startX + (endX - startX) * progress
            const arcT = Math.sin(progress * Math.PI)
            const moonY = baseY - (baseY - peakY) * arcT

            // Phase: 0 → 1 full cycle in sync with arc
            const phase = progress

            // Moon glow: peaks at full moon (phase 0.5 = arc apex)
            const glowStrength = Math.sin(progress * Math.PI)
            if (glowStrength > 0.02) {
                const gr = moonRadius * (2 + glowStrength * 3)
                ctx.beginPath()
                ctx.arc(moonX, moonY, gr, 0, Math.PI * 2)
                const mg = ctx.createRadialGradient(moonX, moonY, moonRadius * 0.3, moonX, moonY, gr)
                mg.addColorStop(0, `rgba(180, 200, 255, ${glowStrength * 0.35})`)
                mg.addColorStop(0.35, `rgba(140, 165, 255, ${glowStrength * 0.15})`)
                mg.addColorStop(1, "rgba(120, 140, 255, 0)")
                ctx.fillStyle = mg
                ctx.fill()
            }

            // Only draw if not fully new moon (avoids pointless draw at extremes)
            if (progress > 0.01 && progress < 0.99) {
                drawMoonPhase(ctx, moonX, moonY, moonRadius, phase, cratersRef.current)
            }

            // ─── MOON TRAIL (subtle) ────────────────────
            if (progress > 0.05 && progress < 0.95) {
                ctx.globalAlpha = 0.03
                const trailSteps = 12
                for (let i = 1; i <= trailSteps; i++) {
                    const tp = progress - i * 0.015
                    if (tp < 0) break
                    const tx2 = startX + (endX - startX) * tp
                    const ty2 = baseY - (baseY - peakY) * Math.sin(tp * Math.PI)
                    const tr = moonRadius * (1 - i * 0.04)
                    if (tr > 0) {
                        ctx.beginPath()
                        ctx.arc(tx2, ty2, tr, 0, Math.PI * 2)
                        ctx.fillStyle = "rgba(160, 180, 255, 0.5)"
                        ctx.fill()
                    }
                }
                ctx.globalAlpha = 1
            }

            ctx.restore()
        }

        rafId = requestAnimationFrame(render)

        // ─── GSAP TIMELINE ──────────────────────────────
        const tl = gsap.timeline()

        // Moon arc: 0 → 1 over 2.2 seconds
        tl.to(stateRef.current, {
            progress: 1,
            duration: 2.2,
            ease: "sine.inOut",
        }, 0)

        // Fade out container
        tl.to(stateRef.current, {
            containerOpacity: 0,
            duration: 0.5,
            ease: "power2.in",
            onUpdate: () => {
                container.style.opacity = String(stateRef.current.containerOpacity)
            },
            onComplete: () => {
                cancelAnimationFrame(rafId)
                setIntroDone(true)
            },
        }, 2.0)

        return () => {
            window.removeEventListener("resize", resize)
            cancelAnimationFrame(rafId)
            tl.kill()
        }
    }, [])

    if (introDone) return null

    return (
        <section
            ref={containerRef}
            className="fixed inset-0 w-full h-full z-[100] overflow-hidden"
        >
            <canvas
                ref={canvasRef}
                className="absolute inset-0"
            />
        </section>
    )
}

// update v1.1
