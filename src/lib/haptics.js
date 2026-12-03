// Haptic "tick" on taps and actions.
//
// Android/Chrome: the Vibration API.
// iPhone: Safari has no vibration API, but iOS plays the system haptic when a native
// <input type="checkbox" switch> is flipped. Some iOS versions only allow it when the user's OWN
// tap flips the switch (code-triggered flips are silent). So there are two families of methods:
//   • code methods (head/body/pointer): the app flips a hidden switch during your tap
//   • tap-through methods (tap/tapHidden): every button gets an invisible <label> for a hidden
//     switch laid over it, so your finger flips the switch itself, and the tap still reaches the button.
// Settings → Haptics lets the user test each and keep the one that ticks on their phone.

import { readPref } from './storage'

export const HAPTIC_METHODS = {
  head: 'Method 1 · code, hidden switch in <head>',
  body: 'Method 2 · code, invisible switch on the page',
  pointer: 'Method 3 · code, on touch-down',
  tap: 'Method 4 · your tap flips an invisible switch',
  tapHidden: 'Method 5 · your tap flips a hidden switch',
}
const TAP_METHODS = new Set(['tap', 'tapHidden'])

// v2 key: older builds saved code methods that don't tick on newer iOS; the new default is
// the tap-through method (your own tap flips the switch), which is what iOS allows.
export const METHOD_KEY = 'pl:hapticMethod2'
export const currentMethod = () => readPref(METHOD_KEY, 'tap')

// ── code methods ──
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

// ── tap-through: one shared hidden switch per variant + an invisible label over every button ──
export function ensureTapSwitch(variant) {
  const id = variant === 'tapHidden' ? 'haptic-sw-hidden' : 'haptic-sw'
  if (!document.getElementById(id)) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    input.id = id
    input.tabIndex = -1
    input.setAttribute('aria-hidden', 'true')
    input.className = variant === 'tapHidden' ? 'haptic-sw-hidden' : 'haptic-sw-visible'
    document.body.appendChild(input)
  }
  return id
}

/** One tick from code (used for code methods, swipes, pull-to-refresh). */
export function haptic(force) {
  try {
    if (!force && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8)
      return
    }
    const m = force || currentMethod()
    if (TAP_METHODS.has(m)) return // ticks come from the user's own tap on the overlays
    if (m === 'body') viaBody()
    else viaHead()
  } catch {
    /* haptics are a nicety – never let them break a tap */
  }
}

const TAPPABLE = 'button, a[href], [role="button"], [role="switch"], [role="tab"], [role="menuitem"]'

// ── Tap-through "shield" ──
// On touch-down over a button, place a temporary invisible <label for=switch> exactly over it.
// The finger-lift lands on that label, so YOUR tap flips the switch (iOS plays the tick), then we
// pass the tap on to the real button with el.click(). Nothing is ever put inside React's DOM.
let shield = null
let shieldTarget = null
function removeShield() {
  shield?.remove()
  shield = null
  shieldTarget = null
}
function onTouchDown(e) {
  const m = currentMethod()
  if (!TAP_METHODS.has(m) || e.pointerType !== 'touch') return
  const t = e.target
  if (!(t instanceof Element) || t.closest('[data-no-haptic], .haptic-test-switch, input, select, textarea, label')) return
  const el = t.closest(TAPPABLE)
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return
  removeShield()
  const r = el.getBoundingClientRect()
  const label = document.createElement('label')
  label.htmlFor = ensureTapSwitch(m)
  label.className = 'haptic-shield'
  label.setAttribute('aria-hidden', 'true')
  Object.assign(label.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
  label.addEventListener('click', () => {
    const target = shieldTarget
    setTimeout(removeShield, 0) // after the label has flipped the switch
    target?.click() // the button still does its normal job (submit, navigate, open…)
  })
  document.body.appendChild(label)
  shield = label
  shieldTarget = el
}

let listenersOn = false
/** Install once at startup (safe to call again after the user picks a different method). */
export function installHaptics() {
  if (listenersOn) return
  listenersOn = true
  const onTap = (e) => {
    const t = e.target
    if (!(t instanceof Element) || t.closest('.haptic-switch, .haptic-shield, .haptic-test-switch, [data-no-haptic]')) return
    const el = t.closest(TAPPABLE)
    if (el && !el.disabled && el.getAttribute('aria-disabled') !== 'true') haptic()
  }
  // code methods
  document.addEventListener('pointerdown', (e) => currentMethod() === 'pointer' && e.pointerType === 'touch' && onTap(e), { capture: true })
  document.addEventListener('click', (e) => !['pointer', 'tap', 'tapHidden'].includes(currentMethod()) && onTap(e), { capture: true })
  // tap-through methods
  document.addEventListener('pointerdown', onTouchDown, { capture: true })
  const clear = () => setTimeout(() => shield && !shield.matches(':active') && removeShield(), 450) // finger lifted / moved away without a click
  document.addEventListener('pointercancel', removeShield, { capture: true })
  document.addEventListener('pointerup', clear, { capture: true })
  window.addEventListener('scroll', removeShield, { capture: true, passive: true })
}
