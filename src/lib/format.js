import { readPref } from './storage'

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export const getCurrency = () => readPref('pl:currency', 'Rs')

export function money(n, { compact = false } = {}) {
  const v = Number(n) || 0
  const cur = getCurrency()
  const sign = v < 0 ? '-' : ''
  const abs = Math.abs(v)
  if (compact && abs >= 1000) {
    const units = [
      [1e7, 'Cr'],
      [1e5, 'L'],
      [1e3, 'K'],
    ]
    for (const [d, s] of units) {
      if (abs >= d) return `${sign}${cur} ${nf2.format(+(abs / d).toFixed(1))}${s}`
    }
  }
  return `${sign}${cur} ${Number.isInteger(abs) ? nf0.format(abs) : nf2.format(abs)}`
}

export const pad = (n) => String(n).padStart(2, '0')

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + delta, 1))
}

export function monthLabel(key, style = 'long') {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  if (style === 'short') return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
  if (style === 'name') return d.toLocaleDateString('en-US', { month: 'long' })
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Sensible default date for a new entry while viewing `month`. */
export function defaultDateFor(month) {
  const today = todayISO()
  return today.startsWith(month) ? today : `${month}-01`
}

export function dayLabel(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
}

/** Accepts "1,200", "1200.5", "  300 " → number, otherwise NaN. */
export function parseAmount(v) {
  if (typeof v === 'number') return v
  if (typeof v !== 'string') return NaN
  const s = v.replace(/[,\s]/g, '').replace(/^(rs\.?|pkr)/i, '')
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN
  return Number(s)
}
