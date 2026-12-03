import { animate, useMotionValue, useReducedMotion } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { money } from '../lib/format'

/**
 * Counts up/down to `value`. Writes straight to the DOM on each frame (no React re-render),
 * so many numbers can animate at once without dropping frames.
 */
export default function AnimatedNumber({ value, format = money, duration = 0.8 }) {
  const reduce = useReducedMotion()
  const ref = useRef(null)
  const mv = useMotionValue(value)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduce) {
      mv.set(value)
      el.textContent = format(value)
      return
    }
    const controls = animate(mv, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = format(Math.round(v))
      },
      onComplete: () => {
        el.textContent = format(value) // exact value (keeps paisa) once settled
      },
    })
    return () => controls.stop()
  }, [value, duration, mv, reduce, format])

  return (
    <span ref={ref} className="tabular">
      {format(value)}
    </span>
  )
}
