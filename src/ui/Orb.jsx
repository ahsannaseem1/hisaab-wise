import { useEffect, useRef } from 'react'

/**
 * Hisaab AI's avatar: a dark liquid-glass sphere with coloured light flowing inside it.
 *
 * The light is drawn on a <canvas> by ONE shared animation loop for every orb on screen. Blob
 * positions follow sums of sine waves with unrelated speeds (time-based noise), so the motion never
 * visibly repeats or jumps. The glass rim and highlight are separate, still layers on top, so it reads
 * as light moving inside glass – not a spinning picture. Each orb pauses only while off screen or
 * while the app is hidden, and resumes instantly. With Reduce Motion it keeps a very slow drift.
 */

const orbs = new Set()
let raf = 0
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// light sources: colour (r,g,b), size, and per-axis wave speeds/phases (incommensurate → never loops)
const BLOBS = [
  { c: [70, 255, 205], r: 0.5, fx: [0.31, 0.83], fy: [0.27, 0.61], px: 0.3, py: 1.9, a: 1 },
  { c: [40, 130, 255], r: 0.58, fx: [0.23, 0.57], fy: [0.37, 0.71], px: 2.4, py: 0.7, a: 0.9 },
  { c: [235, 246, 255], r: 0.4, fx: [0.41, 0.97], fy: [0.33, 0.89], px: 4.1, py: 3.3, a: 0.75 },
  { c: [165, 120, 255], r: 0.4, fx: [0.29, 0.67], fy: [0.47, 1.07], px: 5.6, py: 2.2, a: 0.8 },
]

function draw(o, now) {
  const { ctx, px } = o
  if (!ctx) return
  const speed = (reduced() ? 0.2 : 1) * (o.thinking ? 2.6 : 1)
  // integrate time with the current speed so changing speed never makes the light jump
  const dt = Math.min(0.1, (now - (o.last || now)) / 1000)
  o.last = now
  o.time = (o.time ?? o.seed) + dt * speed
  const t = o.time
  const w = px
  const c = w / 2
  ctx.clearRect(0, 0, w, w)
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.clip()
  // deep base
  const base = ctx.createRadialGradient(c * 1.35, c * 0.55, 0, c, c, c * 1.05)
  base.addColorStop(0, '#01050b')
  base.addColorStop(0.45, '#031a2f')
  base.addColorStop(0.8, '#0a3a68')
  base.addColorStop(1, '#2b7cc0')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, w, w)
  // flowing light
  ctx.globalCompositeOperation = 'screen'
  for (const b of BLOBS) {
    const x = c + c * 0.42 * (Math.sin(t * b.fx[0] + b.px) * 0.7 + Math.sin(t * b.fx[1] + b.px * 1.7) * 0.3)
    const y = c + c * 0.42 * (Math.cos(t * b.fy[0] + b.py) * 0.7 + Math.sin(t * b.fy[1] + b.py * 1.3) * 0.3)
    const r = c * b.r * (1 + 0.18 * Math.sin(t * 0.53 + b.px))
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const [R, G, B] = b.c
    g.addColorStop(0, `rgba(${R},${G},${B},${b.a})`)
    g.addColorStop(0.55, `rgba(${R},${G},${B},${b.a * 0.35})`)
    g.addColorStop(1, `rgba(${R},${G},${B},0)`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, w)
  }
  // keep a dark core so it stays a deep glass sphere, not a flat glow
  ctx.globalCompositeOperation = 'source-over'
  const shade = ctx.createRadialGradient(c * 1.15, c * 0.85, 0, c, c, c)
  shade.addColorStop(0, `rgba(1,6,14,${0.3 + 0.12 * Math.sin(t * 0.37)})`)
  shade.addColorStop(0.6, 'rgba(2,10,20,0.05)')
  shade.addColorStop(1, 'rgba(2,10,20,0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, w)
  ctx.restore()
  // gentle breathing: scale + glow (on the wrapper, not the glass highlight's position)
  const breath = Math.sin(t * 1.15)
  o.el.style.setProperty('--breath', (1 + 0.022 * breath).toFixed(4))
  o.el.style.setProperty('--glow', (0.55 + 0.25 * (breath + 1) * 0.5).toFixed(3))
}

function frame(now) {
  raf = 0
  if (document.hidden) return
  let any = false
  for (const o of orbs) {
    if (!o.visible) {
      o.last = 0
      continue
    }
    any = true
    draw(o, now)
  }
  if (any) raf = requestAnimationFrame(frame)
}
function wake() {
  if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', wake)
  window.addEventListener('focus', wake)
}

export default function Orb({ size = 44, ring = false, className = '', thinking = false }) {
  const wrap = useRef(null)
  const canvas = useRef(null)
  const state = useRef(null)

  useEffect(() => {
    const el = wrap.current
    const cv = canvas.current
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const px = Math.max(16, Math.round(size * dpr))
    cv.width = px
    cv.height = px
    const o = { el, ctx: cv.getContext('2d'), px, seed: Math.random() * 1000, visible: true, thinking }
    state.current = o
    orbs.add(o)
    draw(o, performance.now()) // first frame immediately – never a blank or frozen orb
    let io
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(([e]) => {
        o.visible = e.isIntersecting
        if (o.visible) wake()
      })
      io.observe(el)
    }
    wake()
    return () => {
      orbs.delete(o)
      io?.disconnect()
    }
  }, [size, thinking])

  return (
    <span ref={wrap} className={`orb ${thinking ? 'is-thinking' : ''} ${className}`} style={{ '--orb': `${size}px` }} aria-hidden="true">
      {ring && (
        <>
          <span className="orb-ring r1" />
          <span className="orb-ring r2" />
        </>
      )}
      <span className="orb-glow" />
      <span className="orb-ball">
        <canvas ref={canvas} className="orb-canvas" />
        <span className="orb-rim" />
        <span className="orb-glint" />
      </span>
    </span>
  )
}

