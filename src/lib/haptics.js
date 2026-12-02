// Haptic "tick" on taps.
// Android/Chrome: the Vibration API. iPhone (iOS 18+): Safari has no vibration API, but
// clicking the label of a native <input type="checkbox" switch> plays the system haptic.
// Proven pattern: the switch sits INSIDE the label, is created fresh for every tap,
// clicked during the user's own tap, then removed.

export function haptic() {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(8)
      return
    }
    const label = document.createElement('label')
    label.setAttribute('aria-hidden', 'true')
    label.className = 'haptic-switch'
    label.style.display = 'none'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    label.appendChild(input)
    document.head.appendChild(label)
    label.click()
    label.remove()
  } catch {
    /* haptics are a nicety – never let them break a tap */
  }
}

const TAPPABLE = 'button, a[href], [role="button"], [role="switch"], [role="tab"], select, input[type="checkbox"], input[type="radio"]'

/** One listener for the whole app: every tap on a button-like element gets a tick. */
export function installHaptics() {
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target
      if (!(t instanceof Element) || t.closest('.haptic-switch')) return // our own switch
      const el = t.closest(TAPPABLE)
      if (el && !el.disabled && el.getAttribute('aria-disabled') !== 'true') haptic()
    },
    { capture: true },
  )
}
