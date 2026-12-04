// The person's own order and show / hide choices for categories (Settings → Categories).
// Stored as a personal setting (synced to their account, like the theme), so it also covers the
// suggested categories (Food, Salary …) before they've ever been used – no database change needed.
//   { expense: [key…], income: [key…], hidden: [key…] }   key = category id, or "s:<name>" for a suggestion
// Hiding only removes a category from the pickers: its transactions still show and still count.
import { useEffect, useState } from 'react'
import { SUGGESTED_CATEGORIES, SUGGESTED_INCOME_CATEGORIES } from './categorize'
import { readPref, writePref } from './storage'

export const LAYOUT_KEY = 'pl:catLayout'
const EVENT = 'hw:catlayout'
const BLANK = { expense: [], income: [], hidden: [] }

export const readLayout = () => ({ ...BLANK, ...(readPref(LAYOUT_KEY, null) || {}) })
export function saveLayout(layout) {
  writePref(LAYOUT_KEY, layout)
  window.dispatchEvent(new Event(EVENT))
}

export const suggestedFor = (kind) => (kind === 'income' ? SUGGESTED_INCOME_CATEGORIES : SUGGESTED_CATEGORIES)
const sKey = (name) => `s:${name.toLowerCase()}`
// a created category keeps the place (and hidden state) its suggestion had
const keysOf = (e) => (e.id ? [e.id, sKey(e.name)] : [sKey(e.name)])

/** Every category of one kind – the person's own plus suggestions not created yet – in their order. */
export function layoutList(kind, own, layout = readLayout()) {
  const entries = [
    ...own.map((c) => ({ key: c.id, id: c.id, name: c.name, icon: c.icon, color: c.color, budget: c.budget, cat: c })),
    ...suggestedFor(kind)
      .filter((s) => !own.some((c) => c.name.toLowerCase() === s.name.toLowerCase()))
      .map((s) => ({ key: sKey(s.name), suggested: s, name: s.name, icon: s.icon, color: s.color })),
  ]
  const order = layout[kind] || []
  const hidden = new Set(layout.hidden || [])
  const pos = (e) => Math.min(...keysOf(e).map((k) => (order.includes(k) ? order.indexOf(k) : Infinity)))
  return entries
    .map((e, i) => ({ ...e, hidden: keysOf(e).some((k) => hidden.has(k)), pos: pos(e), i }))
    .sort((a, b) => (a.pos === b.pos ? a.i - b.i : a.pos - b.pos))
    .map(({ pos: _p, i: _i, ...e }) => e)
}

export function saveOrder(kind, list) {
  const l = readLayout()
  saveLayout({ ...l, [kind]: list.map((e) => e.key) })
}

export function setHidden(entry, hide) {
  const l = readLayout()
  const keys = new Set(keysOf(entry))
  const rest = (l.hidden || []).filter((k) => !keys.has(k))
  saveLayout({ ...l, hidden: hide ? [...rest, entry.key] : rest })
}

/** Re-renders when the layout changes here or arrives from the account. */
export function useCatLayout() {
  const [layout, setLayout] = useState(readLayout)
  useEffect(() => {
    const on = () => setLayout(readLayout())
    window.addEventListener(EVENT, on)
    window.addEventListener('hw:prefs', on)
    return () => {
      window.removeEventListener(EVENT, on)
      window.removeEventListener('hw:prefs', on)
    }
  }, [])
  return layout
}
