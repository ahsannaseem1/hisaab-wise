// Haptic "tick" on taps and actions.
// Android/Chrome: the Vibration API. iPhone: Safari has no vibration API; iOS 18+ plays the
// system haptic when a native <input type="checkbox" switch> is toggled. Web apps trigger that by
// clicking a switch's label during the user's own tap. iOS is picky about how, so there are
// variants; Settings → Haptics lets the user pick the one that works on their phone.

import { readPref } from './storage'

export const HAPTIC_METHODS = {
  head: 'Method 1 · hidden switch in <head>',
  body: 'Method 2 · invisible switch on the page',
  pointer: 'Method 3 · on touch-down',
}

const method = () => readPref('pl:hapticMethod', 'head')

function viaHead() {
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
}

let bodySwitch = null
function viaBody() {
  if (!bodySwitch) {
    const label = document.createElement('label')
    label.setAttribute('aria-hidden', 'true')
    label.className = 'haptic-switch haptic-switch-visible'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    input.tabIndex = -1
    label.appendChild(input)
    document.body.appendChild(label)
    bodySwitch = label
  }
  bodySwitch.click()
}

/** One tick. `force` picks a specific iPhone method (used by the Settings test). */
export function haptic(force) {
  try {
    if (!force && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8)
      return
    }
    const m = force || method()
    if (m === 'body') viaBody()
    else viaHead() // 'head' and 'pointer' (pointer only changes WHEN it fires)
  } catch {
    /* haptics are a nicety – never let them break a tap */
  }
}

const TAPPABLE = 'button, a[href], [role="button"], [role="switch"], [role="tab"], [role="menuitem"], select, input[type="checkbox"]:not([switch]), input[type="radio"]'

/** One listener for the whole app: every tap on a button-like element gets a tick. */
export function installHaptics() {
  const onTap = (e) => {
    const t = e.target
    if (!(t instanceof Element) || t.closest('.haptic-switch, .haptic-test-switch, [data-no-haptic]')) return
    const el = t.closest(TAPPABLE)
    if (el && !el.disabled && el.getAttribute('aria-disabled') !== 'true') haptic()
  }
  // Method 3 fires on touch-down (feels instant); the others on click.
  document.addEventListener('pointerdown', (e) => method() === 'pointer' && e.pointerType === 'touch' && onTap(e), { capture: true })
  document.addEventListener('click', (e) => method() !== 'pointer' && onTap(e), { capture: true })
}
