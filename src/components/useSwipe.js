import { useRef } from 'react'

/**
 * Horizontal swipe on an element: swipe left → onLeft, right → onRight.
 * Ignores mostly-vertical moves (scrolling) and starts at the screen edge (iPhone back gesture).
 */
export default function useSwipe({ onLeft, onRight, threshold = 50 }) {
  const start = useRef(null)
  return {
    onTouchStart: (e) => {
      const t = e.touches[0]
      start.current = t.clientX < 24 || t.clientX > window.innerWidth - 24 ? null : { x: t.clientX, y: t.clientY }
    },
    onTouchEnd: (e) => {
      if (!start.current) return
      const t = e.changedTouches[0]
      const dx = t.clientX - start.current.x
      const dy = t.clientY - start.current.y
      start.current = null
      if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (dx < 0) onLeft?.()
      else onRight?.()
    },
  }
}
