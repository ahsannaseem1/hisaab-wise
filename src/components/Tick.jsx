import { useLayoutEffect, useRef } from 'react'

/**
 * Invisible label for the hidden haptic switch, laid over its button (see lib/haptics.js).
 * Your own tap lands on it and flips the switch – the only way iOS plays a haptic for a web app –
 * then the click carries on to the button. It's part of the React tree, so re-renders keep it.
 */
export default function Tick() {
  const ref = useRef(null)
  // Make the parent button the label's frame (done once here instead of a costly CSS :has() rule).
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement
    if (!parent) return
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative'
    parent.style.isolation = 'isolate' // keeps the label's z-index inside its own button
  }, [])
  return <label ref={ref} htmlFor="haptic-sw" className="tick" aria-hidden="true" />
}
