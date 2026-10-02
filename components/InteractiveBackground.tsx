'use client'

import React, { useRef, useEffect } from 'react'

export default function InteractiveBackground() {
  const ref = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let dpr = window.devicePixelRatio || 1
    let width = window.innerWidth
    let height = window.innerHeight

    // capture non-null references for inner functions (TypeScript safety)
    const canv = canvas as HTMLCanvasElement
    const context = ctx as CanvasRenderingContext2D

    function resize() {
      dpr = window.devicePixelRatio || 1
      width = window.innerWidth
      height = window.innerHeight
      canv.width = Math.floor(width * dpr)
      canv.height = Math.floor(height * dpr)
      canv.style.width = width + 'px'
      canv.style.height = height + 'px'
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()

    // Colors from CSS variables
    const css = getComputedStyle(document.documentElement)
    const primaryRgb = css.getPropertyValue('--color-primary-rgb')?.trim() || '59,130,246'
    const secondaryRgb = css.getPropertyValue('--color-secondary')?.trim() || '#0ea5e9'

    type Particle = {
      x: number
      y: number
      vx: number
      vy: number
      size: number
      life: number
      maxLife: number
      hueOffset: number
    }

    const particles: Particle[] = []
    const PARTICLE_COUNT = Math.max(30, Math.floor(width / 40)) // Reduced count for better performance

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        size: 1 + Math.random() * 2,
        life: Math.random() * 100,
        maxLife: 400 + Math.random() * 600,
        hueOffset: Math.random() * 40 - 20,
      })
    }

    const mouse = { x: -9999, y: -9999, down: false }

    function onMove(e: MouseEvent) {
      mouse.x = e.clientX
      mouse.y = e.clientY
    }
    function onLeave() {
      mouse.x = -9999
      mouse.y = -9999
    }
    function onDown() { mouse.down = true }
    function onUp() { mouse.down = false }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseout', onLeave)
    window.addEventListener('resize', resize)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)

    let raf = 0
    let lastTime = 0
    const FPS_LIMIT = 60
    const FRAME_MIN_TIME = 1000 / FPS_LIMIT

    function step(timestamp: number) {
      if (timestamp - lastTime < FRAME_MIN_TIME) {
        raf = requestAnimationFrame(step)
        return
      }
      lastTime = timestamp

      // Dynamic theme colors
      const currentCss = getComputedStyle(document.documentElement)
      const currentPrimaryRgb = currentCss.getPropertyValue('--color-primary-rgb')?.trim() || '59,130,246'

      context.clearRect(0, 0, width, height)

      // subtle radial background shift
      const grad = context.createLinearGradient(0, 0, width, height)
      grad.addColorStop(0, `rgba(${currentPrimaryRgb},0.03)`)
      grad.addColorStop(1, `rgba(${currentPrimaryRgb},0.02)`)
      context.fillStyle = grad
      context.fillRect(0, 0, width, height)

      for (let p of particles) {
        // ... (interaction logic remains same)
        const dx = p.x - mouse.x
        const dy = p.y - mouse.y
        const dist = Math.sqrt(dx * dx + dy * dy) + 0.001

        if (dist < 160) {
          const force = (160 - dist) / 160
          p.vx += (dx / dist) * force * 0.6
          p.vy += (dy / dist) * force * 0.6
        }
        if (mouse.down) {
          p.vx += (mouse.x - p.x) * 0.0006
          p.vy += (mouse.y - p.y) * 0.0006
        }

        p.vx *= 0.995
        p.vy *= 0.995
        p.vx += (Math.random() - 0.5) * 0.02
        p.vy += (Math.random() - 0.5) * 0.02 - 0.001

        p.x += p.vx
        p.y += p.vy

        if (p.x < -20) p.x = width + 20
        if (p.x > width + 20) p.x = -20
        if (p.y < -20) p.y = height + 20
        if (p.y > height + 20) p.y = -20

        p.life += 1
        if (p.life > p.maxLife) {
          p.x = Math.random() * width
          p.y = height + 10
          p.vx = (Math.random() - 0.5) * 1
          p.vy = -1 - Math.random() * 1
          p.life = 0
          p.maxLife = 300 + Math.random() * 800
        }

        const alpha = 0.15 + 0.6 * (1 - p.life / p.maxLife)
        context.beginPath()
        context.fillStyle = `rgba(${currentPrimaryRgb}, ${alpha})`
        context.globalCompositeOperation = 'lighter'
        context.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        context.fill()
      }

      // subtle lines between near particles
      context.globalCompositeOperation = 'source-over'
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i]
          const b = particles[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d < 80) {
            const alpha = (1 - d / 80) * 0.05
            context.strokeStyle = `rgba(${primaryRgb}, ${alpha})`
            context.lineWidth = 0.5
            context.beginPath()
            context.moveTo(a.x, a.y)
            context.lineTo(b.x, b.y)
            context.stroke()
          }
        }
      }

      raf = requestAnimationFrame(step)
    }

    step(performance.now())

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseout', onLeave)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
    }
  }, [])

  return (
    <canvas ref={ref} className="pointer-events-none fixed inset-0 -z-50" />
  )
}

// update v1.1
