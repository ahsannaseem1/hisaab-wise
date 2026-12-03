// Haptic "tick" on taps.
//
// Android/Chrome: the Vibration API.
// iPhone: Safari has no vibration API, and iOS only plays a haptic when the user's OWN tap flips a
// native <input type="checkbox" switch> (switches flipped by code are silent). So every button
// contains an invisible <label for="haptic-sw"> (components/Tick.jsx): your tap lands on it, flips
// the one hidden switch (tick), and the click carries on to the button. Nothing is added or moved
// when you touch the screen – iOS holds back taps on pages that change under the finger.
//   The switch is display:none; when haptics are turned off it is disabled, so the labels do nothing.

import { readPref, writePref } from './storage'

// On/off is a personal setting (follows the signed-in person). The tick always uses the hidden
// switch (the former "Method 5", the one that worked best on iPhone).
export const HAPTICS_KEY = 'pl:haptics'
export const hapticsOn = () => readPref(HAPTICS_KEY, true) !== false
export function setHapticsOn(on) {
  writePref(HAPTICS_KEY, on)
  ensureSwitch()
}

/** The one shared switch every <Tick/> label points at. Disabled = haptics off (labels do nothing). */
export function ensureSwitch() {
  let sw = document.getElementById('haptic-sw')
  if (!sw) {
    sw = document.createElement('input')
    sw.type = 'checkbox'
    sw.setAttribute('switch', '')
    sw.id = 'haptic-sw'
    sw.tabIndex = -1
    sw.setAttribute('aria-hidden', 'true')
    sw.className = 'haptic-sw-hidden'
    document.body.appendChild(sw)
  }
  sw.disabled = !hapticsOn()
  return sw
}

/** Tick from code (swipes, celebrations): works on Android; on iPhone taps already tick. */
export function haptic(pattern = 8) {
  if (!hapticsOn()) return
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return // browsers block it before the first tap
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  } catch {
    /* haptics are a nicety – never let them break anything */
  }
}

let installed = false
export function installHaptics() {
  ensureSwitch()
  if (installed) return
  installed = true
  // another person signed in (or their settings arrived from the account): re-apply on/off
  window.addEventListener('hw:prefs', ensureSwitch)
  document.addEventListener('click', (e) => {
    const t = e.target
    if (!(t instanceof Element)) return
    const tick = t.closest('.tick')
    if (tick) {
      // A label inside a submit button takes over the click (so the switch flips), which stops the
      // browser's own submit – submit the form ourselves, exactly once.
      const btn = tick.parentElement
      if (btn?.matches('button[type="submit"], button:not([type])') && btn.form && !btn.disabled) btn.form.requestSubmit(btn)
      return
    }
    // Android: buttons without a Tick still vibrate
    if (typeof navigator.vibrate === 'function' && t.closest('button, a[href], [role="switch"], [role="tab"], [role="menuitem"]') && !t.closest('[data-no-haptic]')) haptic()
  })
  // Android: taps on Tick-ed buttons
  document.addEventListener('click', (e) => typeof navigator.vibrate === 'function' && e.target instanceof Element && e.target.closest('.tick') && haptic(), { capture: true })
}
