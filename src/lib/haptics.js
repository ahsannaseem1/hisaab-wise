// Haptic "tick" on taps.
// Android/Chrome: the Vibration API. iPhone: Safari has no vibration API, but since iOS 18
// toggling a native <input type="checkbox" switch> plays the system haptic – so we keep a
// hidden one and flip it (must happen inside a real tap, which is why this runs from a click).

let iosSwitch = null

function ensureSwitch() {
  if (iosSwitch) return iosSwitch
  const id = 'haptic-switch'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.id = id
  input.setAttribute('switch', '')
  input.className = 'haptic-switch'
  input.tabIndex = -1
  input.setAttribute('aria-hidden', 'true')
  const label = document.createElement('label')
  label.htmlFor = id
  label.className = 'haptic-switch'
  label.setAttribute('aria-hidden', 'true')
  document.body.append(input, label)
  iosSwitch = label
  return label
}

export function haptic() {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(8)
      return
    }
    ensureSwitch().click()
  } catch {
    /* haptics are a nicety – never let them break a tap */
  }
}

const TAPPABLE = 'button, a[href], [role="button"], [role="switch"], [role="tab"], select, input[type="checkbox"]:not(.haptic-switch), input[type="radio"]'

/** One listener for the whole app: every tap on a button-like element gets a tick. */
export function installHaptics() {
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target
      if (!(t instanceof Element) || t.closest('.haptic-switch')) return // our own hidden switch
      const el = t.closest(TAPPABLE)
      if (el && !el.disabled && el.getAttribute('aria-disabled') !== 'true') haptic()
    },
    { capture: true },
  )
}
