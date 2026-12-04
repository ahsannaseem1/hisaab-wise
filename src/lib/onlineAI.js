// Hisaab AI online (Google Gemini, through our own Supabase Edge Function "hisaab-ai" that holds the
// key). Used only when: signed in (never for guests), online, and "Online AI" is on in Settings.
// What is sent: a money SUMMARY (totals, categories, budgets, goals, recent titles + amounts) – no
// names, emails, notes or account details. Anything that fails falls back to the on-device answer.
import { getCurrency, money, monthKey, monthLabel } from './format'
import { isGuest } from './guest'
import { jpegBase64 } from './image'
import { goalStats } from './insights'
import { readPref } from './storage'
import { supabase } from './supabase'

export const aiPrefs = () => ({ tips: true, typing: true, online: true, ...(readPref('pl:aiPrefs', {}) || {}) })
export const onlineOn = () => !!supabase && !isGuest() && navigator.onLine !== false && aiPrefs().online !== false

async function call(body, ms) {
  let timer
  const timeout = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), ms)))
  try {
    const { data, error } = await Promise.race([supabase.functions.invoke('hisaab-ai', { body }), timeout])
    if (error) {
      let code = error.message
      try {
        code = (await error.context?.json?.())?.error || code
      } catch {
        /* keep message */
      }
      throw new Error(code)
    }
    if (data?.error) throw new Error(data.error)
    return data
  } finally {
    clearTimeout(timer)
  }
}

/** Chat: messages = [{ role: 'user' | 'ai', text }], context = moneySummary(). → reply text */
export async function askOnline(messages, context) {
  const { reply } = await call({ action: 'chat', messages: messages.slice(-12).map((m) => ({ role: m.role === 'user' ? 'user' : 'ai', text: String(m.text || '').slice(0, 2000) })), context }, 30000)
  if (!reply) throw new Error('empty')
  return reply
}

/** Receipt photo (an upright canvas) → { merchant, total, date, method, category, readable } */
export async function readReceiptOnline(canvas) {
  const { receipt } = await call({ action: 'receipt', image: jpegBase64(canvas), mime: 'image/jpeg' }, 45000)
  return receipt
}

const sum = (rows) => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
const shift = (m, d) => {
  const [y, mo] = m.split('-').map(Number)
  const t = new Date(y, mo - 1 + d, 1)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`
}

/** A short text summary of the person's money for the online AI (no personal details). */
export function moneySummary(data) {
  const { categories = [], incomeCategories = [], expenses = [], incomes = [], loans = [], goals = [], goal_contributions = [], summary = {}, month = monthKey(), deductLoans } = data
  const catName = Object.fromEntries([...categories, ...incomeCategories].map((c) => [c.id, c.name]))
  const lines = []
  lines.push(`Currency: ${getCurrency()} (write amounts like "${money(12500)}"). Today: ${new Date().toISOString().slice(0, 10)}. Month being viewed: ${monthLabel(month)}.`)
  lines.push(`This month: income ${money(summary.income || 0)}, spent ${money(summary.spent || 0)}, loan payments ${money(summary.loansPaid || 0)} paid / ${money(summary.loansPending || 0)} pending, balance ${money(summary.balance || 0)}${deductLoans ? ' (paid loans deducted)' : ''}.`)
  lines.push('Last 6 months (income / spent):')
  for (let i = 5; i >= 0; i--) {
    const m = shift(month, -i)
    const inc = sum(incomes.filter((r) => r.month === m))
    const sp = sum(expenses.filter((r) => r.month === m))
    if (inc || sp) lines.push(`- ${monthLabel(m)}: ${money(inc)} / ${money(sp)}`)
  }
  lines.push('Expense categories this month (spent, budget, last month):')
  for (const c of categories) {
    const now = summary.byCategory?.[c.id] || 0
    const prev = sum(expenses.filter((e) => e.month === shift(month, -1) && e.category_id === c.id))
    if (now || prev || c.budget) lines.push(`- ${c.name}: ${money(now)}${c.budget ? `, budget ${money(c.budget)}` : ''}, last month ${money(prev)}`)
  }
  const byInc = {}
  for (const r of incomes.filter((r) => r.month === month)) byInc[catName[r.category_id] || r.title] = (byInc[catName[r.category_id] || r.title] || 0) + r.amount
  if (Object.keys(byInc).length) lines.push(`Income this month by source: ${Object.entries(byInc).map(([k, v]) => `${k} ${money(v)}`).join(', ')}`)
  const methods = {}
  for (const e of expenses.filter((e) => e.month === month)) methods[e.payment_method || 'Not set'] = (methods[e.payment_method || 'Not set'] || 0) + e.amount
  if (Object.keys(methods).length) lines.push(`Spent this month by payment method: ${Object.entries(methods).map(([k, v]) => `${k} ${money(v)}`).join(', ')}`)
  const g = goalStats(goals, goal_contributions, month)
  if (g.list.length) {
    lines.push('Savings goals:')
    for (const x of g.list) lines.push(`- ${x.name}: saved ${money(x.saved)} of ${money(x.target)}${x.target_date ? `, target date ${x.target_date}` : ''}`)
  }
  const pend = loans.filter((l) => l.status === 'pending')
  if (pend.length) lines.push(`Pending loan payments: ${pend.slice(0, 8).map((l) => `${l.title} ${money(l.amount)} due ${l.due_on}`).join('; ')}`)
  const recent = [...expenses.map((r) => ({ ...r, t: 'expense', d: r.spent_on })), ...incomes.map((r) => ({ ...r, t: 'income', d: r.received_on }))]
    .sort((a, b) => (b.d || '').localeCompare(a.d || ''))
    .slice(0, 30)
  if (recent.length) {
    lines.push('Most recent transactions (date, type, title, amount, category, paid with):')
    for (const r of recent) lines.push(`- ${r.d} ${r.t} "${String(r.title).slice(0, 40)}" ${money(r.amount)}${catName[r.category_id] ? ` · ${catName[r.category_id]}` : ''}${r.payment_method ? ` · ${r.payment_method}` : ''}`)
  }
  return lines.join('\n').slice(0, 14000)
}
