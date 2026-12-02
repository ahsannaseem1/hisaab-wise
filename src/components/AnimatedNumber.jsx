import { animate, useMotionValue, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { money } from '../lib/format'

export default function AnimatedNumber({ value, format = money, duration = 0.9 }) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(value)
  const [display, setDisplay] = useState(value)

  useEffect(() => {
    if (reduce) return
    const controls = animate(mv, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(v),
    })
    return () => controls.stop()
  }, [value, duration, mv, reduce])

  const shown = reduce ? value : display
  // Whole numbers while counting, then the exact value (keeps paisa, matches the list).
  return <span className="tabular">{format(shown === value ? value : Math.round(shown))}</span>
}
