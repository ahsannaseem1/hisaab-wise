import { useEffect, useRef, useState } from 'react'
import { haptic } from '../lib/haptics'

const THRESHOLD = 72 // px of pull needed to trigger a refresh
const MAX = 110

/** Pull down from the very top of the page to refresh (touch screens only). */
export default function usePullToRefresh(onRefresh) {
  const [offset, setOffset] = useState(0)
  const start = useRef(null)
  const current = useRef(0)
  const cb = useRef(onRefresh)
  useEffect(() => {
    cb.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    const blocked = (e) => document.body.style.overflow === 'hidden' || e.target.closest?.('.sheet, .install-hint, input, textarea')
    const onStart = (e) => {
      start.current = window.scrollY <= 0 && !blocked(e) ? e.touches[0].clientY : null
    }
    const onMove = (e) => {
      if (start.current === null) return
      const dy = e.touches[0].clientY - start.current
      current.current = dy <= 0 || window.scrollY > 0 ? 0 : Math.min(MAX, dy * 0.5) // resistance, like iOS
      setOffset(current.current)
    }
    const onEnd = () => {
      if (start.current === null) return
      start.current = null
      const pulled = current.current
      current.current = 0
      setOffset(0)
      if (pulled >= THRESHOLD * 0.75) {
        haptic()
        cb.current?.()
      }
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  return { offset }
}
