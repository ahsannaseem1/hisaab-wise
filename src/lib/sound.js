// UI sounds, synthesised with Web Audio (no audio files, no licensing issues).
// To sound natural rather than robotic, instruments are modelled the way real objects ring:
// several partials (glass, marimba bar, bell, kalimba tine, wood) that fade at different speeds,
// a soft "strike" transient, and a short room reverb on the master output.
// Every event has several presets; the user picks them in Settings → Sounds (Sound lab).
// Respects the iPhone silent switch ("ambient" audio session) and the Sounds on/off toggle.

import { readPref, writePref } from './storage'

const PREF = 'pl:sounds'
export const soundsOn = () => readPref(PREF, false) === true // off until the person turns them on (existing choices kept)
export const setSoundsOn = (v) => writePref(PREF, v)

// ── audio graph: sounds → master (compressor → out) + reverb send ──
const graphs = new WeakMap()
function graph(ac) {
  let g = graphs.get(ac)
  if (g) return g
  const master = ac.createGain()
  master.gain.value = 0.9
  const comp = ac.createDynamicsCompressor()
  comp.threshold.value = -16
  comp.ratio.value = 3
  comp.attack.value = 0.003
  comp.release.value = 0.15
  master.connect(comp).connect(ac.destination)
  // small, soft room: decaying filtered noise as the impulse response
  const len = Math.floor(ac.sampleRate * 0.9)
  const ir = ac.createBuffer(2, len, ac.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < len; i++) {
      lp += 0.25 * (Math.random() * 2 - 1 - lp) // one-pole low-pass → warm, not hissy
      d[i] = lp * Math.pow(1 - i / len, 3.2)
    }
  }
  const verb = ac.createConvolver()
  verb.buffer = ir
  const wet = ac.createGain()
  wet.gain.value = 0.55
  verb.connect(wet).connect(master)
  g = { dry: master, verb }
  graphs.set(ac, g)
  return g
}

// a voice: gain node routed dry + (optionally) to the reverb
let level = 1 // per-preset loudness match (set in play/renderPreset)
function voice(ac, t, peak, attack, release, send = 0.18) {
  const { dry, verb } = graph(ac)
  const g = ac.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(Math.max(0.0002, peak * level), t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release)
  g.connect(dry)
  if (send) {
    const s = ac.createGain()
    s.gain.value = send
    g.connect(s).connect(verb)
  }
  return g
}

// ── instruments ──
const MODES = {
  marimba: [[1, 1, 1], [3.93, 0.22, 0.32], [9.2, 0.06, 0.12]],
  glass: [[1, 1, 1], [2.32, 0.42, 0.75], [4.25, 0.2, 0.5], [6.63, 0.08, 0.32]],
  bell: [[1, 1, 1], [2.0, 0.5, 0.7], [2.76, 0.35, 0.5], [5.4, 0.16, 0.3], [8.93, 0.06, 0.18]],
  kalimba: [[1, 1, 1], [5.92, 0.12, 0.22], [13.3, 0.03, 0.1]],
  wood: [[1, 1, 1], [2.57, 0.35, 0.45], [4.9, 0.1, 0.25]],
}
function struck(ac, t, freq, kind, { vol = 0.2, decay = 0.6, send = 0.2, detune = 0 } = {}) {
  for (const [ratio, amp, dk] of MODES[kind]) {
    const o = ac.createOscillator()
    o.type = 'sine'
    o.frequency.value = freq * ratio
    o.detune.value = detune + (Math.random() * 6 - 3) // tiny imperfection = less "digital"
    const v = voice(ac, t, vol * amp, 0.002, decay * dk, send)
    o.connect(v)
    o.start(t)
    o.stop(t + 0.01 + decay * dk + 0.05)
  }
  // the strike: a tiny filtered noise tick, like a mallet or fingertip
  noiseHit(ac, t, { vol: vol * 0.25, dur: 0.012, type: 'bandpass', freq: Math.min(freq * 3, 8000), q: 1.2, send: 0 })
}
let noiseBuf = null
function noiseHit(ac, t, { vol = 0.1, dur = 0.05, type = 'bandpass', freq = 2000, to, q = 1, attack = 0.002, send = 0.15 } = {}) {
  if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = ac.createBufferSource()
  src.buffer = noiseBuf
  const f = ac.createBiquadFilter()
  f.type = type
  f.Q.value = q
  f.frequency.setValueAtTime(freq, t)
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur)
  src.connect(f).connect(voice(ac, t, vol, attack, dur, send))
  src.start(t, Math.random() * 0.5)
  src.stop(t + attack + dur + 0.05)
}
function glide(ac, t, from, to, { vol = 0.1, dur = 0.08, type = 'sine', send = 0.12 } = {}) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 3000
  o.connect(lp).connect(voice(ac, t, vol, 0.004, dur, send))
  o.start(t)
  o.stop(t + dur + 0.05)
}
const N = (semi) => 440 * Math.pow(2, (semi - 69) / 12) // MIDI note → Hz

// ── presets per event ──
export const SOUND_EVENTS = {
  tap: {
    label: 'Button tap',
    def: 'tick',
    options: {
      tick: ['Soft tick', (ac, t) => (struck(ac, t, 2100, 'wood', { vol: 0.11, decay: 0.05, send: 0.05 }), noiseHit(ac, t, { vol: 0.05, dur: 0.006, type: 'highpass', freq: 4500, send: 0 }))],
      glass: ['Glass tap', (ac, t) => struck(ac, t, N(96), 'glass', { vol: 0.05, decay: 0.16, send: 0.15 })],
      bubble: ['Bubble', (ac, t) => glide(ac, t, 520, 1150, { vol: 0.09, dur: 0.045 })],
      key: ['Keyboard', (ac, t) => (noiseHit(ac, t, { vol: 0.09, dur: 0.012, type: 'bandpass', freq: 3200, q: 0.8, send: 0.02 }), struck(ac, t, 1250, 'wood', { vol: 0.04, decay: 0.03, send: 0 }))],
      droplet: ['Droplet', (ac, t) => (glide(ac, t, 1400, 2600, { vol: 0.06, dur: 0.03 }), struck(ac, t + 0.012, 2600, 'kalimba', { vol: 0.025, decay: 0.08 }))],
    },
  },
  toggle: {
    label: 'Switch',
    def: 'click',
    options: {
      click: ['Switch click', (ac, t, on = true) => (struck(ac, t, on ? 1700 : 2200, 'wood', { vol: 0.1, decay: 0.05, send: 0.05 }), struck(ac, t + 0.045, on ? 2200 : 1700, 'wood', { vol: 0.08, decay: 0.05, send: 0.05 }))],
      blip: ['Soft blip', (ac, t, on = true) => struck(ac, t, on ? N(84) : N(79), 'kalimba', { vol: 0.09, decay: 0.25 })],
      glass: ['Glass', (ac, t, on = true) => struck(ac, t, on ? N(91) : N(86), 'glass', { vol: 0.05, decay: 0.3 })],
    },
  },
  income: {
    label: 'Income added',
    def: 'note',
    options: {
      // bright two-tone chime going up (original sound, ~0.5 s)
      note: ['Note', (ac, t) => {
        struck(ac, t, N(88), 'glass', { vol: 0.07, decay: 0.32, send: 0.22 })
        struck(ac, t, N(88), 'kalimba', { vol: 0.05, decay: 0.22, send: 0.1 })
        struck(ac, t + 0.11, N(95), 'glass', { vol: 0.08, decay: 0.75, send: 0.28 })
        struck(ac, t + 0.11, N(95), 'kalimba', { vol: 0.05, decay: 0.3, send: 0.12 })
      }],
      coins: ['Coins', (ac, t) => {
        struck(ac, t, N(100), 'glass', { vol: 0.07, decay: 0.5 })
        struck(ac, t + 0.09, N(104), 'glass', { vol: 0.08, decay: 0.7 })
        for (let i = 0; i < 6; i++) struck(ac, t + 0.16 + i * 0.045 + Math.random() * 0.02, N(103 + Math.floor(Math.random() * 6)), 'bell', { vol: 0.018, decay: 0.25, send: 0.3 })
      }],
      chime: ['Glass chime', (ac, t) => [84, 88, 91, 96].forEach((n, i) => struck(ac, t + i * 0.07, N(n), 'glass', { vol: 0.07, decay: 0.9, send: 0.3 }))],
      marimba: ['Marimba up', (ac, t) => [72, 76, 79, 84].forEach((n, i) => struck(ac, t + i * 0.06, N(n), 'marimba', { vol: 0.16, decay: 0.55 }))],
      register: ['Cash register', (ac, t) => {
        noiseHit(ac, t, { vol: 0.12, dur: 0.03, type: 'bandpass', freq: 2500, q: 2, send: 0.05 }) // lever
        noiseHit(ac, t + 0.05, { vol: 0.08, dur: 0.04, type: 'bandpass', freq: 1800, q: 3, send: 0.05 })
        struck(ac, t + 0.08, N(93), 'bell', { vol: 0.11, decay: 1.3, send: 0.35 }) // "ding"
        glide(ac, t + 0.12, 140, 90, { vol: 0.1, dur: 0.12 }) // drawer
      }],
      harp: ['Sparkle', (ac, t) => [72, 74, 76, 79, 81, 84, 88].forEach((n, i) => struck(ac, t + i * 0.035, N(n), 'kalimba', { vol: 0.07, decay: 0.6, send: 0.35 }))],
    },
  },
  expense: {
    label: 'Expense added',
    def: 'airy',
    options: {
      // soft, airy swoosh of filtered noise that rises and fades (original sound, ~0.35 s)
      airy: ['Whoosh', (ac, t) => {
        noiseHit(ac, t, { vol: 0.1, dur: 0.36, attack: 0.08, type: 'bandpass', freq: 650, to: 3800, q: 0.7, send: 0.22 })
        noiseHit(ac, t + 0.02, { vol: 0.045, dur: 0.26, attack: 0.08, type: 'highpass', freq: 2500, to: 7000, q: 0.5, send: 0.15 })
      }],
      whoosh: ['Soft whoosh', (ac, t) => (noiseHit(ac, t, { vol: 0.09, dur: 0.32, attack: 0.08, type: 'bandpass', freq: 1800, to: 450, q: 0.9, send: 0.25 }), struck(ac, t + 0.3, N(67), 'marimba', { vol: 0.08, decay: 0.3 }))],
      pop: ['Soft pop', (ac, t) => (glide(ac, t, 900, 380, { vol: 0.12, dur: 0.07 }), struck(ac, t + 0.05, N(72), 'kalimba', { vol: 0.06, decay: 0.3 }))],
      marimbaDown: ['Marimba down', (ac, t) => [79, 76, 72].forEach((n, i) => struck(ac, t + i * 0.07, N(n), 'marimba', { vol: 0.15, decay: 0.5 }))],
      paper: ['Paper swipe', (ac, t) => noiseHit(ac, t, { vol: 0.08, dur: 0.22, attack: 0.05, type: 'highpass', freq: 2500, to: 5000, send: 0.12 })],
      lowbell: ['Low bell', (ac, t) => struck(ac, t, N(67), 'bell', { vol: 0.1, decay: 1.2, send: 0.3 })],
    },
  },
  remove: {
    label: 'Delete',
    def: 'thud',
    options: {
      thud: ['Soft thud', (ac, t) => (glide(ac, t, 180, 70, { vol: 0.2, dur: 0.16 }), noiseHit(ac, t, { vol: 0.05, dur: 0.06, type: 'lowpass', freq: 800, send: 0.05 }))],
      crumple: ['Crumple', (ac, t) => { for (let i = 0; i < 9; i++) noiseHit(ac, t + i * 0.025 + Math.random() * 0.015, { vol: 0.05 + Math.random() * 0.04, dur: 0.012, type: 'bandpass', freq: 2000 + Math.random() * 3000, q: 2, send: 0.05 }) }],
      down: ['Down tone', (ac, t) => (struck(ac, t, N(67), 'kalimba', { vol: 0.09, decay: 0.35 }), struck(ac, t + 0.08, N(60), 'kalimba', { vol: 0.09, decay: 0.5 }))],
    },
  },
  month: {
    label: 'Month change',
    def: 'airy',
    options: {
      // soft airy swish of filtered noise; sweeps up going forward in time, down going back (~0.3 s)
      airy: ['Soft whoosh', (ac, t, dir = 1) => {
        const up = dir >= 0
        noiseHit(ac, t, { vol: 0.1, dur: 0.3, attack: 0.07, type: 'bandpass', freq: up ? 600 : 2600, to: up ? 2600 : 600, q: 0.7, send: 0.2 })
        noiseHit(ac, t + 0.02, { vol: 0.035, dur: 0.22, attack: 0.06, type: 'highpass', freq: up ? 2200 : 5000, to: up ? 5000 : 2200, q: 0.5, send: 0.12 })
      }],
      paper: ['Paper flick', (ac, t) => noiseHit(ac, t, { vol: 0.08, dur: 0.16, attack: 0.03, type: 'highpass', freq: 2500, to: 5200, send: 0.1 })],
    },
  },
  success: {
    label: 'Saved / loan',
    def: 'ding',
    options: {
      ding: ['Ding', (ac, t) => struck(ac, t, N(88), 'bell', { vol: 0.08, decay: 1.0, send: 0.3 })],
      twoNote: ['Two notes', (ac, t) => (struck(ac, t, N(79), 'marimba', { vol: 0.14, decay: 0.4 }), struck(ac, t + 0.08, N(84), 'marimba', { vol: 0.14, decay: 0.6 }))],
      glass: ['Glass', (ac, t) => struck(ac, t, N(91), 'glass', { vol: 0.07, decay: 0.8 })],
    },
  },
}

// Level matching: raw peaks measured by rendering each preset offline; every option in an event
// is scaled to the same target peak, so choices compare fairly and nothing is too quiet or harsh.
const TARGET = { tap: 0.16, toggle: 0.18, income: 0.36, expense: 0.3, remove: 0.3, success: 0.34, month: 0.2 } // gentle
const RAW_PEAK = {
  tap: { tick: 0.039, glass: 0.022, bubble: 0.027, key: 0.019, droplet: 0.02 },
  toggle: { click: 0.067, blip: 0.031, glass: 0.026 },
  income: { note: 0.177, coins: 0.131, chime: 0.172, marimba: 0.278, register: 0.215, harp: 0.181 },
  expense: { airy: 0.07, whoosh: 0.091, pop: 0.054, marimbaDown: 0.212, paper: 0.075, lowbell: 0.093 },
  remove: { thud: 0.061, crumple: 0.029, down: 0.104 },
  success: { ding: 0.075, twoNote: 0.172, glass: 0.055 },
  month: { airy: 0.056, paper: 0.071 },
}
const levelFor = (ev, id) => (RAW_PEAK[ev]?.[id] ? TARGET[ev] / RAW_PEAK[ev][id] : 1)

const prefKey = (ev) => `pl:sound:${ev}`
export const chosenSound = (ev) => {
  const c = readPref(prefKey(ev), SOUND_EVENTS[ev].def)
  return c === 'off' || SOUND_EVENTS[ev].options[c] ? c : SOUND_EVENTS[ev].def
}
export const chooseSound = (ev, id) => writePref(prefKey(ev), id)

// ── live context ──
let ctx = null
function audio() {
  if (!soundsOn()) return null
  try {
    if (!ctx) {
      if (navigator.audioSession) navigator.audioSession.type = 'ambient' // obey the silent switch, mix with music
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctx = new AC({ latencyHint: 'interactive' })
    }
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** Play an event's chosen preset (or a specific one, for previews). */
export function play(ev, id = chosenSound(ev), ...args) {
  if (id === 'off') return
  const ac = audio()
  const fn = SOUND_EVENTS[ev]?.options[id]?.[1]
  if (!ac || !fn) return
  try {
    level = levelFor(ev, id)
    fn(ac, ac.currentTime + 0.005, ...args)
  } catch {
    /* never let a sound break the app */
  }
}

/** Render a preset into an offline buffer (used by tests to check loudness/clipping). */
export async function renderPreset(ev, id, seconds = 1.6, sampleRate = 44100, raw = false) {
  const ac = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate)
  level = raw ? 1 : levelFor(ev, id)
  SOUND_EVENTS[ev].options[id][1](ac, 0.01)
  level = 1
  return ac.startRendering()
}

// existing call sites
export const sounds = {
  tap: () => play('tap'),
  toggle: (on = true) => play('toggle', undefined, on),
  income: () => play('income'),
  expense: () => play('expense'),
  remove: () => play('remove'),
  success: () => play('success'),
  month: (dir = 1) => play('month', undefined, dir),
}

/** Tap sound on every button tap (and the switch tick on toggles). */
export function installSounds() {
  // unlock audio on the first touch and get the shared noise ready, so the first sound plays instantly
  document.addEventListener(
    'pointerdown',
    () => {
      const ac = audio()
      if (ac && (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate)) noiseHit(ac, ac.currentTime, { vol: 0.00001, dur: 0.01, send: 0 })
    },
    { once: true, capture: true },
  )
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
