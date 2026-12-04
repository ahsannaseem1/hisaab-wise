// Shared money maths for the screens and for Hisaab AI. Everything is computed on the device from
// the person's own data – nothing is sent anywhere.

import { methodGroup } from './payments'
import { monthKey, pad, shiftMonth, todayISO } from './format'

export const sumAmt = (rows) => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (iso, n) => {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return isoOf(d)
}
export const dateOf = (row) => row.spent_on || row.received_on || row.due_on || row.added_on || ''

/** Income + expenses as one list (newest first), each tagged with its table. */
export function transactions({ expenses = [], incomes = [] }) {
  return [...expenses.map((r) => ({ ...r, _type: 'expenses', _date: r.spent_on })), ...incomes.map((r) => ({ ...r, _type: 'incomes', _date: r.received_on }))].sort(
    (a, b) => b._date.localeCompare(a._date) || (b.created_at || '').localeCompare(a.created_at || ''),
  )
}

const timeOf = (row) => {
  if (!row.created_at) return ''
  const d = new Date(row.created_at)
  // only show a time when the entry was made on the day it happened
  if (isoOf(d) !== dateOf(row)) return ''
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

/** "Today, 10:30 AM" / "Yesterday" / "Mon 1 Dec" */
export function whenLabel(row, { time = true } = {}) {
  const iso = dateOf(row)
  const t = time ? timeOf(row) : ''
  const today = todayISO()
  let day
  if (iso === today) day = 'Today'
  else if (iso === addDays(today, -1)) day = 'Yesterday'
  else day = parseISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return t ? `${day}, ${t}` : day
}
export const timeLabel = (row) => timeOf(row)

/** Section heading for a day: TODAY / YESTERDAY / MONDAY 1 DEC */
export function dayHeading(iso) {
  const today = todayISO()
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  return parseISO(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
}

/** Monday of the week containing iso */
export function weekStart(iso) {
  const d = parseISO(iso)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return isoOf(d)
}

const inRange = (rows, from, to) => rows.filter((r) => {
  const d = dateOf(r)
  return d >= from && d <= to
})

/** Home "Spending" card: 'week' = Mon–Sun bars, 'month' = one bar per week of this month. */
export function spendingPeriod(expenses, period, today = todayISO()) {
  if (period === 'week') {
    const start = weekStart(today)
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
    const bars = days.map((d) => ({ label: 'MTWTFSS'[days.indexOf(d)], value: sumAmt(expenses.filter((e) => e.spent_on === d)), current: d === today, future: d > today }))
    const total = sumAmt(inRange(expenses, start, today))
    // last week up to the same weekday, so the comparison is fair
    const prev = sumAmt(inRange(expenses, addDays(start, -7), addDays(today, -7)))
    return { bars, total, prev, prevLabel: 'last week' }
  }
  const m = today.slice(0, 7)
  const first = `${m}-01`
  const bars = []
  const [yy, mm] = m.split('-').map(Number)
  const lastDay = `${m}-${pad(new Date(yy, mm, 0).getDate())}`
  for (let s = first; s <= lastDay; s = addDays(s, 7)) {
    const e = [addDays(s, 6), lastDay, today].sort()[0]
    bars.push({ label: `W${bars.length + 1}`, value: s > today ? 0 : sumAmt(inRange(expenses, s, e)), current: s <= today && today <= addDays(s, 6), future: s > today })
  }
  const total = sumAmt(inRange(expenses, first, today))
  const pm = shiftMonth(m, -1)
  const prevEnd = `${pm}-${today.slice(8)}`
  const prev = sumAmt(inRange(expenses, `${pm}-01`, prevEnd))
  return { bars, total, prev, prevLabel: 'last month' }
}

/** % change vs before, or null when there's nothing to compare. */
export const delta = (now, before) => (before > 0 ? (now - before) / before : null)

/** Spending by category for some expense rows → [{ id, name, icon, color, amount, pct }] */
export function byCategory(expenses, categories) {
  const total = sumAmt(expenses)
  const map = new Map()
  for (const e of expenses) map.set(e.category_id, (map.get(e.category_id) || 0) + e.amount)
  return [...map.entries()]
    .map(([id, amount]) => {
      const c = categories.find((x) => x.id === id) || { name: 'Other', icon: 'shapes', color: '#8a8a8e' }
      return { id, name: c.name, icon: c.icon, color: c.color, budget: c.budget, amount, pct: total ? amount / total : 0 }
    })
    .sort((a, b) => b.amount - a.amount)
}

/** Cash vs card vs bank… → [{ name, amount, pct }] */
export function byPayment(rows) {
  const total = sumAmt(rows)
  const map = new Map()
  for (const r of rows) {
    const g = methodGroup(r.payment_method)
    map.set(g, (map.get(g) || 0) + r.amount)
  }
  return [...map.entries()].map(([name, amount]) => ({ name, amount, pct: total ? amount / total : 0 })).sort((a, b) => b.amount - a.amount)
}

/** Category budgets for a month. Bars turn red at 90%. */
export function budgets(categories, expenses, month = monthKey()) {
  return categories
    .filter((c) => c.budget > 0)
    .map((c) => {
      const spent = sumAmt(expenses.filter((e) => e.month === month && e.category_id === c.id))
      const pct = spent / c.budget
      return { ...c, spent, limit: c.budget, pct, left: c.budget - spent, level: pct > 1 ? 'over' : pct >= 0.9 ? 'near' : 'ok' }
    })
    .sort((a, b) => b.pct - a.pct)
}

export function daysLeftInMonth(month = monthKey(), today = todayISO()) {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  if (today.slice(0, 7) !== month) return 0
  return last - Number(today.slice(8)) + 1
}

/** Savings goals with progress. */
export function goalStats(goals, contributions, month = monthKey()) {
  const list = goals.map((g) => {
    const rows = contributions.filter((c) => c.goal_id === g.id)
    const saved = Math.max(0, sumAmt(rows))
    const pct = g.target ? Math.min(1, saved / g.target) : 0
    return { ...g, saved, pct, toGo: Math.max(0, g.target - saved), thisMonth: sumAmt(rows.filter((c) => c.added_on?.startsWith(month))) }
  })
  const saved = sumAmt(list.map((g) => ({ amount: g.saved })))
  const target = sumAmt(list.map((g) => ({ amount: g.target })))
  return { list, saved, target, pct: target ? saved / target : 0, thisMonth: sumAmt(list.map((g) => ({ amount: g.thisMonth }))), active: list.filter((g) => g.pct < 1).length }
}

/** Insights chart: buckets for a range. */
export function rangeSeries(rows, range, today = todayISO()) {
  if (range === '7D' || range === '1M') {
    const days = range === '7D' ? 7 : 30
    const from = addDays(today, -(days - 1))
    return {
      from,
      points: Array.from({ length: days }, (_, i) => {
        const d = addDays(from, i)
        return { key: d, label: parseISO(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: sumAmt(rows.filter((r) => dateOf(r) === d)) }
      }),
    }
  }
  if (range === '3M') {
    const from = weekStart(addDays(today, -7 * 12))
    const points = []
    for (let s = from; s <= today; s = addDays(s, 7)) points.push({ key: s, label: parseISO(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: sumAmt(inRange(rows, s, addDays(s, 6))) })
    return { from, points }
  }
  const all = rows.map(dateOf).filter(Boolean).sort()
  const months = range === '1Y' ? 12 : Math.max(2, all.length ? monthsBetween(all[0].slice(0, 7), today.slice(0, 7)) + 1 : 2)
  const end = today.slice(0, 7)
  const list = Array.from({ length: months }, (_, i) => shiftMonth(end, i - months + 1))
  return {
    from: `${list[0]}-01`,
    points: list.map((m) => ({ key: m, label: parseISO(`${m}-01`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }), value: sumAmt(rows.filter((r) => dateOf(r).startsWith(m))) })),
  }
}
const monthsBetween = (a, b) => {
  const [y1, m1] = a.split('-').map(Number)
  const [y2, m2] = b.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}

/** Short transaction reference shown on Details, e.g. #HW-3F9A2C */
export const txRef = (row) => `#HW-${String(row.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`

/** One month's numbers – the same rules as Transactions (income vs expenses; loans are separate). */
export function monthStats(m, { expenses = [], incomes = [] }) {
  const ex = expenses.filter((e) => e.month === m)
  const inc = incomes.filter((i) => i.month === m)
  const income = sumAmt(inc)
  const spent = sumAmt(ex)
  return { m, income, spent, net: income - spent, rate: income > 0 ? (income - spent) / income : null, ex, inc }
}

/** Income grouped by source (title), like categories for spending. */
export function bySource(incomes) {
  const total = sumAmt(incomes)
  const map = new Map()
  for (const r of incomes) map.set(r.title.trim(), (map.get(r.title.trim()) || 0) + r.amount)
  return [...map.entries()].map(([name, amount]) => ({ id: name, name, amount, pct: total ? amount / total : 0 })).sort((a, b) => b.amount - a.amount)
}

/** First month that has any data (for the "All" range). */
export function firstMonth({ expenses = [], incomes = [] }) {
  let min = null
  for (const r of [...expenses, ...incomes]) if (r.month && (!min || r.month < min)) min = r.month
  return min
}
