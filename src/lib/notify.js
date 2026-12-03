// In-app notifications, generated on the device from the person's own data (no push, no server).
// Read/unread is a personal setting, so it follows the person across devices.

import { useEffect, useState } from 'react'
import { money, monthKey, monthLabel, shiftMonth, todayISO } from './format'
import { addDays, budgets, byCategory, goalStats, sumAmt } from './insights'
import { readPref, writePref } from './storage'

const READ_KEY = 'pl:notifRead'
export const NOTIF_EVENT = 'hw:notif-read'

export function readIds() {
  const v = readPref(READ_KEY, [])
  return new Set(Array.isArray(v) ? v : [])
}
export function markRead(ids) {
  const set = readIds()
  for (const id of ids) set.add(id)
  writePref(READ_KEY, [...set].slice(-300)) // keep it small
  window.dispatchEvent(new Event(NOTIF_EVENT))
}

/** Re-renders when notifications are read (here or after another person's settings load). */
export function useReadIds() {
  const [ids, setIds] = useState(readIds)
  useEffect(() => {
    const on = () => setIds(readIds())
    window.addEventListener(NOTIF_EVENT, on)
    window.addEventListener('hw:prefs', on)
    return () => {
      window.removeEventListener(NOTIF_EVENT, on)
      window.removeEventListener('hw:prefs', on)
    }
  }, [])
  return ids
}

export const NOTIF_KINDS = [
  ['budget', 'Budget alerts', 'When a category reaches 90% of its budget'],
  ['income', 'Income received', 'Salary and other money coming in'],
  ['bill', 'Bills & loans', 'Unpaid loan payments'],
  ['goal', 'Goal milestones', 'When a savings goal passes 25%, 50%, 75% and 100%'],
  ['ai', 'Hisaab AI insights', 'Tips to save, based on your spending'],
]
export const notifSettings = () => ({ ...(readPref('pl:notifSettings', {}) || {}) })
export function saveNotifSettings(s) {
  writePref('pl:notifSettings', s)
  window.dispatchEvent(new Event(NOTIF_EVENT))
}

/** The biggest saving opportunity this month, as one sentence + a question for Hisaab AI. */
export function savingTip({ expenses, categories }, today = todayISO()) {
  const month = today.slice(0, 7)
  const prev = shiftMonth(month, -1)
  const day = Number(today.slice(8))
  const now = byCategory(expenses.filter((e) => e.month === month), categories)
  const before = byCategory(expenses.filter((e) => e.month === prev && Number(e.spent_on.slice(8)) <= day), categories)
  let best = null
  for (const c of now) {
    const b = before.find((x) => x.id === c.id)?.amount || 0
    const up = c.amount - b
    if (b > 0 && up > 0 && up / b > 0.15 && (!best || up > best.up)) best = { ...c, up, pct: up / b }
  }
  if (best)
    return {
      id: `ai:${month}:${best.id}`,
      text: `You've spent ${Math.round(best.pct * 100)}% more on ${best.name} than this time last month. Cutting ${money(Math.round(best.up / 2 / 100) * 100)} this month brings it back in line.`,
      ask: `How can I spend less on ${best.name}?`,
    }
  const top = now[0]
  if (top)
    return {
      id: `ai:${month}:top:${top.id}`,
      text: `${top.name} is your biggest expense this month (${Math.round(top.pct * 100)}% of spending). Small changes there save the most.`,
      ask: 'How can I save more?',
    }
  return null
}

/** All notifications, newest first. kind: 'ai' | 'alert' | 'payment' */
export function buildNotifications(data, { name = '' } = {}) {
  const { expenses = [], incomes = [], loans = [], categories = [], goals = [], goal_contributions = [] } = data
  const today = todayISO()
  const month = monthKey()
  const out = []
  const now = new Date().toISOString()

  const tip = savingTip({ expenses, categories }, today)
  if (tip) out.push({ id: tip.id, kind: 'ai', title: 'Hisaab AI insight', text: tip.text, when: `${today}T08:00:00`, ask: tip.ask })

  for (const b of budgets(categories, expenses, month)) {
    if (b.level === 'ok') continue
    out.push({
      id: `budget:${b.id}:${month}:${b.level}`,
      kind: 'alert',
      icon: 'warning',
      tone: b.level === 'over' ? 'neg' : 'warn',
      title: b.level === 'over' ? 'Over budget' : 'Budget alert',
      text: b.level === 'over' ? `${b.name} is ${money(b.spent - b.limit)} over its ${monthLabel(month, 'name')} budget.` : `You've used ${Math.round(b.pct * 100)}% of your ${b.name} budget for ${monthLabel(month, 'name')}.`,
      when: now,
      to: '/budgets',
    })
  }

  for (const r of incomes.filter((i) => i.received_on >= addDays(today, -7))) {
    out.push({ id: `income:${r.id}`, kind: 'payment', icon: 'income', tone: 'pos', title: `${r.title} received`, text: `+${money(r.amount)}${r.note ? ` from ${r.note}` : ''} was added to your balance.`, when: r.created_at || `${r.received_on}T09:00:00`, to: `/t/incomes/${r.id}` })
  }

  for (const l of loans.filter((x) => x.status === 'pending')) {
    const overdue = l.due_on < today
    out.push({
      id: `bill:${l.id}:${l.due_on}`,
      kind: 'payment',
      icon: 'bill',
      tone: 'neg',
      title: overdue ? 'Payment overdue' : 'Payment due',
      text: `${l.title} of ${money(l.amount)} is ${overdue ? 'still unpaid' : 'due'} (${new Date(l.due_on).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}).`,
      when: `${l.due_on}T07:00:00`,
      to: '/loans',
    })
  }

  for (const g of goalStats(goals, goal_contributions).list) {
    const mark = [1, 0.75, 0.5, 0.25].find((m) => g.pct >= m)
    if (!mark) continue
    out.push({
      id: `goal:${g.id}:${mark}`,
      kind: 'alert',
      icon: 'goal',
      tone: 'purple',
      title: mark === 1 ? 'Goal reached 🎉' : 'Goal milestone 🎉',
      text: mark === 1 ? `${g.name} is fully funded. Well done${name ? `, ${name}` : ''}!` : `${g.name} reached ${Math.round(g.pct * 100)}%. Keep going${name ? `, ${name}` : ''}!`,
      when: (goal_contributions.filter((c) => c.goal_id === g.id)[0]?.created_at) || now,
      to: '/goals',
    })
  }
  const on = notifSettings()
  const tips = (readPref('pl:aiPrefs', {}) || {}).tips !== false
  const type = (n) => n.id.split(':')[0]
  return out.filter((n) => on[type(n)] !== false && (type(n) !== 'ai' || tips)).sort((a, b) => String(b.when).localeCompare(String(a.when)))
}

export const unreadCount = (list, read) => list.filter((n) => !read.has(n.id)).length
export { sumAmt }
