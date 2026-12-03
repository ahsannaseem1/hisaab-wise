// UI sounds, synthesised with Web Audio (no audio files). Inspired by iOS: a crisp keyboard-like
// tap, a bright "cha-ching" for income, a "whoosh-tock" for expenses, a soft thud for deletes.
// Respects the iPhone silent switch ("ambient" audio session) and the Settings → Sounds toggle.

import { readPref, writePref } from './storage'

const PREF = 'pl:sounds'
export const soundsOn = () => readPref(PREF, true)
export const setSoundsOn = (v) => writePref(PREF, v)

let ctx = null
function audio() {
  if (!soundsOn()) return null
  try {
    if (!ctx) {
      // iOS 17+: "ambient" = obey the silent switch and mix with music instead of pausing it
      if (navigator.audioSession) navigator.audioSession.type = 'ambient'
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  } catch {
    return null
  }
}

// ── building blocks ──
function tone(ac, { freq, to, type = 'sine', at = 0, dur = 0.1, vol = 0.1, attack = 0.004 }) {
  const t = ac.currentTime + at
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ac.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}
function noise(ac, { at = 0, dur = 0.1, vol = 0.08, type = 'bandpass', freq = 2000, to, q = 1 }) {
  const t = ac.currentTime + at
  const len = Math.ceil(ac.sampleRate * dur)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const src = ac.createBufferSource()
  src.buffer = buf
  const f = ac.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(freq, t)
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 3))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(ac.destination)
  src.start(t)
  src.stop(t + dur + 0.02)
}
// a struck bell: fundamental + inharmonic partials
function bell(ac, freq, at, vol = 0.09) {
  for (const [ratio, v, d] of [[1, 1, 0.55], [2.76, 0.4, 0.3], [5.4, 0.18, 0.18]]) tone(ac, { freq: freq * ratio, at, dur: d, vol: vol * v, attack: 0.002 })
}

// ── the sounds ──
export const sounds = {
  /** iOS-keyboard-like click: tiny and crisp. */
  tap() {
    const ac = audio()
    if (!ac) return
    noise(ac, { dur: 0.018, vol: 0.05, type: 'highpass', freq: 3500 })
    tone(ac, { freq: 1500, to: 900, type: 'triangle', dur: 0.03, vol: 0.025 })
  },
  /** Two-tone tick for switches. */
  toggle(on = true) {
    const ac = audio()
    if (!ac) return
    tone(ac, { freq: on ? 880 : 1175, dur: 0.05, vol: 0.05, type: 'triangle' })
    tone(ac, { freq: on ? 1175 : 880, at: 0.05, dur: 0.06, vol: 0.05, type: 'triangle' })
  },
  /** Income: bright rising "cha-ching" with coin shimmer. */
  income() {
    const ac = audio()
    if (!ac) return
    noise(ac, { dur: 0.06, vol: 0.06, type: 'highpass', freq: 5000 }) // "cha"
    bell(ac, 1318.5, 0.05) // E6
    bell(ac, 1975.5, 0.17, 0.1) // B6 "ching"
    for (const at of [0.2, 0.27, 0.35, 0.42]) noise(ac, { at, dur: 0.05, vol: 0.025, type: 'bandpass', freq: 7000, q: 8 }) // coins
  },
  /** Expense: a quick "whoosh" out, then a soft wooden "tock". */
  expense() {
    const ac = audio()
    if (!ac) return
    noise(ac, { dur: 0.26, vol: 0.07, type: 'bandpass', freq: 2400, to: 380, q: 1.4 })
    tone(ac, { freq: 520, to: 300, at: 0.22, dur: 0.08, vol: 0.09 })
  },
  /** Delete: low soft thud. */
  remove() {
    const ac = audio()
    if (!ac) return
    tone(ac, { freq: 170, to: 60, dur: 0.16, vol: 0.16 })
    noise(ac, { dur: 0.08, vol: 0.04, type: 'lowpass', freq: 900 })
  },
  /** Generic success (e.g. loan saved). */
  success() {
    const ac = audio()
    if (!ac) return
    tone(ac, { freq: 988, dur: 0.12, vol: 0.06, type: 'sine' })
    tone(ac, { freq: 1319, at: 0.09, dur: 0.18, vol: 0.06, type: 'sine' })
  },
}

/** Soft tap sound on every button tap (and the switch tick on toggles). */
export function installSounds() {
  // Unlock audio on the very first touch (browsers only allow sound after a user gesture).
  const unlock = () => audio()
  document.addEventListener('pointerdown', unlock, { once: true, capture: true })
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target
      if (!(t instanceof Element) || t.id === 'haptic-sw' || t.closest('[data-no-sound]')) return
      const sw = t.closest('[role="switch"]')
      if (sw) return sounds.toggle(sw.getAttribute('aria-checked') !== 'true')
      if (t.closest('button, a[href], [role="link"], [role="tab"], [role="menuitem"], .tick')) sounds.tap()
    },
    { capture: true },
  )
}
