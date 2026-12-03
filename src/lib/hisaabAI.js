// Hisaab AI – a private, on-device money assistant.
// It understands common questions about the person's own money and answers from their real data
// (transactions, budgets, goals, loans, payment methods). Nothing is sent to any server or AI company.
// Answers are { text, cards, actions, chips }; actions are only carried out after the person taps them.

import { money, monthKey, monthLabel, shiftMonth, todayISO } from './format'
import { budgets, byCategory, byPayment, daysLeftInMonth, goalStats, sumAmt } from './insights'
import { prefUser } from './storage'

// ── chat history: kept on this phone only, per person; never for guests ──
const chatKey = () => {
  const u = prefUser()
  return u && u !== 'guest' ? `hw:chat:${u}` : null
}
export function loadChat() {
  const k = chatKey()
  if (!k) return []
  try {
    const v = JSON.parse(localStorage.getItem(k) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
export function saveChat(msgs) {
  const k = chatKey()
  if (!k) return
  try {
    localStorage.setItem(k, JSON.stringify(msgs.slice(-60)))
  } catch {
    /* storage full – history is a nicety */
  }
}
export function clearChat() {
  const k = chatKey()
  if (k) localStorage.removeItem(k)
}

export const STARTERS = ['Budget Planner', 'Spending Insights', 'Goal Tracker', 'How can I save more?', 'How much cash did I spend?']

// ── helpers ──
const pct = (x) => `${Math.round(x * 100)}%`
const round = (n, step = 500) => Math.max(step, Math.round(n / step) * step)
const cardRows = (list) => list.map((c) => ({ name: c.name, icon: c.icon, amount: c.amount, pct: c.pct }))

/** "50,000" / "50k" / "2 lakh" / "Rs 1.5 lac" → number */
export function parseMoney(q) {
  const m = q.match(/(?:rs\.?|pkr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac|l|crore|cr)?\b/i)
  if (!m) return null
  let n = Number(m[1].replace(/,/g, ''))
  const u = (m[2] || '').toLowerCase()
  if (u === 'k' || u === 'thousand') n *= 1e3
  else if (u === 'lakh' || u === 'lac' || u === 'l') n *= 1e5
  else if (u === 'crore' || u === 'cr') n *= 1e7
  return n > 0 ? n : null
}
function parseMonths(q) {
  const m = q.match(/(\d+)\s*(month|months|mo)\b/i)
  if (m) return Math.max(1, Math.min(120, Number(m[1])))
  const y = q.match(/(\d+)\s*(year|years|yr)\b/i)
  if (y) return Math.max(1, Math.min(10, Number(y[1]))) * 12
  if (/next year|a year|one year/i.test(q)) return 12
  return null
}

/** Average monthly spend per category over the last `n` complete months. */
function monthlyAverages(expenses, categories, n = 3) {
  const end = shiftMonth(monthKey(), -1)
  const months = Array.from({ length: n }, (_, i) => shiftMonth(end, -i))
  const active = months.filter((m) => expenses.some((e) => e.month === m))
  const k = Math.max(1, active.length)
  return byCategory(expenses.filter((e) => active.includes(e.month)), categories).map((c) => ({ ...c, avg: c.amount / k }))
}

function monthTotals(d, m) {
  const ex = d.expenses.filter((e) => e.month === m)
  const inc = d.incomes.filter((i) => i.month === m)
  return { spent: sumAmt(ex), income: sumAmt(inc), ex, inc }
}

// ── intents ──
function spendingAnswer(d, name) {
  const m = monthKey()
  const pm = shiftMonth(m, -1)
  const now = monthTotals(d, m)
  const day = Number(todayISO().slice(8))
  const prevSame = sumAmt(d.expenses.filter((e) => e.month === pm && Number(e.spent_on.slice(8)) <= day))
  const cats = byCategory(now.ex, d.categories)
  if (!cats.length) return { text: `You haven't added any expenses in ${monthLabel(m, 'name')} yet${name ? `, ${name}` : ''}. Tap + to add one and I'll break it down for you.`, chips: ['Spending last month', 'Budget Planner'] }
  const delta = prevSame > 0 ? (now.spent - prevSame) / prevSame : null
  const top = cats[0]
  return {
    text: `Hey${name ? ` ${name}` : ''}! 👋 Let's review your spending for ${monthLabel(m, 'name')}.`,
    cards: [{ type: 'spending', title: 'Your monthly spending', total: now.spent, delta, deltaLabel: 'than this time last month', rows: cardRows(cats.slice(0, 5)) }],
    after: `${top.name} is your biggest expense (${pct(top.pct)}).${delta !== null && delta > 0.1 ? ' Spending is running higher than last month, so small daily changes there will help most.' : ' Small daily changes there can help you save more.'}`,
    chips: ['Create a budget', 'How can I save more?', 'Biggest expenses'],
  }
}

function saveAnswer(d, name, focusCat) {
  const m = monthKey()
  const avgs = monthlyAverages(d.expenses, d.categories)
  const incomeAvg = (() => {
    const months = [1, 2, 3].map((i) => shiftMonth(m, -i)).filter((x) => d.incomes.some((r) => r.month === x))
    return months.length ? sumAmt(d.incomes.filter((r) => months.includes(r.month))) / months.length : 0
  })()
  const spentAvg = sumAmt(avgs.map((a) => ({ amount: a.avg })))
  if (focusCat) {
    const c = avgs.find((a) => a.id === focusCat.id)
    const now = sumAmt(d.expenses.filter((e) => e.month === m && e.category_id === focusCat.id))
    const items = byTitle(d.expenses.filter((e) => e.category_id === focusCat.id && e.month >= shiftMonth(m, -2)))
    const target = c ? round(c.avg * 0.85, 100) : null
    return {
      text: `Here's how to spend less on **${focusCat.name}**:\n\n1. **Set a limit** ${target ? `of about ${money(target)} a month (15% below your usual ${money(round(c.avg, 100))})` : 'for the month'} and check it weekly.\n2. **Watch the big repeats**: ${items.slice(0, 3).map((i) => `${i.title} (${money(i.amount)})`).join(', ') || 'your most frequent items'}.\n3. **Plan ahead**: buy in bulk or set one day for these purchases instead of many small trips.\n\nYou've spent ${money(now)} on ${focusCat.name} so far this month.`,
      actions: target && !focusCat.budget ? [{ label: `Set ${focusCat.name} budget to ${money(target)}`, kind: 'setBudgets', payload: [{ id: focusCat.id, budget: target, name: focusCat.name }] }] : [],
      chips: ['Budget Planner', 'Where did my money go?'],
    }
  }
  const top = avgs[0]
  const subs = d.expenses.filter((e) => /netflix|spotify|youtube|subscription|internet|load|gym/i.test(e.title) && e.month === shiftMonth(m, -1))
  const rate = incomeAvg ? (incomeAvg - spentAvg) / incomeAvg : null
  const lines = [
    top ? `**1. Reduce ${top.name.toLowerCase()} spending**\nIt averages ${money(round(top.avg, 100))} a month. A weekly limit of ${money(round((top.avg * 0.85) / 4.3, 100))} would save about ${money(round(top.avg * 0.15, 100))} a month.` : '**1. Track every expense**\nThe more you add, the better my tips get.',
    `**2. Save before spending**\n${incomeAvg ? `Move ${money(round(incomeAvg * 0.1, 500))} (10% of your income) into a goal as soon as salary arrives.` : 'Set aside a fixed amount whenever income comes in.'}`,
    `**3. Review recurring bills**\n${subs.length ? `Check ${subs.slice(0, 3).map((s) => s.title).join(', ')}; cancel anything you no longer use.` : 'Check subscriptions and services you no longer need.'}`,
  ]
  return {
    text: `Hey${name ? ` ${name}` : ''}! 👋 Let's help you save more without making life difficult.\n\nBased on your spending, here are 3 ways to get started:\n\n${lines.join('\n\n')}\n\n${rate !== null ? `You currently keep about ${pct(Math.max(0, rate))} of what you earn. ` : ''}Let's make a plan that works for you. 💚`,
    chips: ['Create a monthly savings plan', 'Help me save Rs 50,000', 'Create a budget'],
  }
}

function byTitle(rows) {
  const map = new Map()
  for (const r of rows) {
    const k = r.title.trim()
    map.set(k, { title: k, amount: (map.get(k)?.amount || 0) + r.amount })
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
}

function createBudgetAnswer(d) {
  const avgs = monthlyAverages(d.expenses, d.categories).slice(0, 5)
  if (!avgs.length) return { text: "I need a month or so of expenses to suggest budgets. Add a few and ask me again, or set one yourself in the Budget Planner.", actions: [{ label: 'Open Budget Planner', kind: 'navigate', to: '/budgets' }] }
  const rows = avgs.map((c) => ({ id: c.id, name: c.name, icon: c.icon, avg: c.avg, budget: round(c.avg * 0.9) }))
  return {
    text: 'Here is a budget based on your last 3 months, about 10% below what you usually spend in each category:',
    cards: [{ type: 'plan', title: 'Suggested monthly budget', rows: rows.map((r) => [r.name, money(r.budget), `usually ${money(round(r.avg, 100))}`]), total: sumAmt(rows.map((r) => ({ amount: r.budget }))) }],
    actions: [{ label: 'Set these budgets', kind: 'setBudgets', payload: rows.map((r) => ({ id: r.id, budget: r.budget, name: r.name })) }],
    after: 'Tap the button to save them. You can change any of them later in the Budget Planner.',
    chips: ['Budget Planner', 'How can I save more?'],
  }
}

function budgetStatusAnswer(d) {
  const list = budgets(d.categories, d.expenses, monthKey())
  if (!list.length) return createBudgetAnswer(d)
  const days = daysLeftInMonth()
  const bad = list.filter((b) => b.level !== 'ok')
  return {
    text: bad.length ? `${bad.length} budget${bad.length > 1 ? 's need' : ' needs'} attention with ${days} day${days === 1 ? '' : 's'} left in ${monthLabel(monthKey(), 'name')}:` : `All ${list.length} budgets are on track with ${days} days to go. 👍`,
    cards: [{ type: 'budgets', rows: list.map((b) => ({ name: b.name, icon: b.icon, spent: b.spent, limit: b.limit, pct: b.pct, level: b.level })) }],
    actions: [{ label: 'Open Budget Planner', kind: 'navigate', to: '/budgets' }],
    chips: bad.length ? [`How can I spend less on ${bad[0].name}?`, 'Create a budget'] : ['How can I save more?', 'Goal Tracker'],
  }
}

function goalPlanAnswer(d, q) {
  const amount = parseMoney(q)
  const months = parseMonths(q) || 6
  const m = monthKey()
  const avgIn = sumAmt(d.incomes.filter((r) => r.month >= shiftMonth(m, -3) && r.month < m)) / 3
  const avgOut = sumAmt(d.expenses.filter((r) => r.month >= shiftMonth(m, -3) && r.month < m)) / 3
  const surplus = avgIn - avgOut
  if (!amount) {
    const per = surplus > 0 ? round(surplus * 0.5) : 5000
    return {
      text: `A good monthly savings plan is to save **half of what's left after expenses**. ${surplus > 0 ? `You usually have about ${money(round(surplus, 100))} left each month, so aim for **${money(per)} a month**.` : `Right now your spending is close to your income, so start small with **${money(per)} a month** and grow it.`}`,
      cards: [{ type: 'plan', title: 'Monthly savings plan', rows: [['Usual income', money(round(avgIn, 100))], ['Usual spending', money(round(avgOut, 100))], ['Save each month', money(per)], ['In 12 months', money(per * 12)]] }],
      actions: d.features?.goals ? [{ label: `Create a goal: ${money(per * 12)} in a year`, kind: 'createGoal', payload: { name: 'Savings plan', target: per * 12, months: 12 } }] : [],
      chips: ['Help me save Rs 50,000', 'Goal Tracker'],
    }
  }
  const per = Math.ceil(amount / months / 100) * 100
  const ok = surplus > 0 && per <= surplus
  return {
    text: `To save **${money(amount)}** in **${months} month${months > 1 ? 's' : ''}**, put aside **${money(per)} a month** (about ${money(Math.ceil(per / 4.3 / 10) * 10)} a week).\n\n${surplus > 0 ? (ok ? `That fits: you usually have ${money(round(surplus, 100))} left each month. ✅` : `That's more than the ${money(round(surplus, 100))} you usually have left, so try ${Math.ceil(amount / Math.max(surplus * 0.8, 1))} months instead, or cut back on your biggest category.`) : "Your spending is close to your income right now, so we'll need to trim a category or two to make room."}`,
    actions: d.features?.goals ? [{ label: `Create goal: ${money(amount)} in ${months} months`, kind: 'createGoal', payload: { name: 'My savings goal', target: amount, months } }] : [],
    chips: ['How can I save more?', 'Goal Tracker'],
  }
}

function goalsAnswer(d) {
  const s = goalStats(d.goals || [], d.goal_contributions || [])
  if (!s.list.length) return { text: "You don't have any savings goals yet. Want to start one? For example: “Help me save Rs 100,000 in 10 months”.", actions: [{ label: 'Open Savings Goals', kind: 'navigate', to: '/goals' }], chips: ['Help me save Rs 100,000 in 10 months', 'Create a monthly savings plan'] }
  return {
    text: `You've saved **${money(s.saved)}** of ${money(s.target)} across ${s.list.length} goal${s.list.length > 1 ? 's' : ''} (${pct(s.pct)}).${s.thisMonth > 0 ? ` ${money(s.thisMonth)} went in this month. 💪` : ' Nothing added this month yet.'}`,
    cards: [{ type: 'goals', rows: s.list.map((g) => ({ name: g.name, pct: g.pct, saved: g.saved, target: g.target, color: g.color })) }],
    actions: [{ label: 'Open Savings Goals', kind: 'navigate', to: '/goals' }],
    chips: ['Help me save Rs 50,000', 'How can I save more?'],
  }
}

function paymentAnswer(d, q) {
  const m = monthKey()
  const income = /income|receiv|earn|salary/.test(q)
  const rows = (income ? d.incomes : d.expenses).filter((r) => r.month === m)
  const parts = byPayment(rows)
  const want = /cash/.test(q) ? 'Cash' : /card|visa|master/.test(q) ? 'Card' : /jazz|easy|wallet/.test(q) ? 'Mobile wallet' : /bank|transfer|cheque/.test(q) ? 'Bank' : null
  const hit = want && parts.find((p) => p.name === want)
  const unset = parts.find((p) => p.name === 'Not set')
  return {
    text: hit ? `You ${income ? 'received' : 'spent'} **${money(hit.amount)}** by ${want.toLowerCase()} in ${monthLabel(m, 'name')} (${pct(hit.pct)} of the total).` : want ? `Nothing ${income ? 'received' : 'spent'} by ${want.toLowerCase()} in ${monthLabel(m, 'name')} so far.` : `Here's how your ${income ? 'income came in' : 'money went out'} in ${monthLabel(m, 'name')}:`,
    cards: parts.length ? [{ type: 'payments', title: income ? 'Income by method' : 'Spending by method', rows: parts }] : [],
    after: unset && unset.pct > 0.2 ? `Tip: ${pct(unset.pct)} has no payment method yet. Set it when you add or edit a transaction for better answers.` : undefined,
    chips: [income ? 'How much cash did I spend?' : 'How did I receive income?', 'Where did my money go?'],
  }
}

function incomeAnswer(d) {
  const m = monthKey()
  const now = monthTotals(d, m)
  const prev = monthTotals(d, shiftMonth(m, -1))
  const src = byTitle(now.inc)
  return {
    text: now.income ? `You've received **${money(now.income)}** in ${monthLabel(m, 'name')}${prev.income ? ` (${money(prev.income)} last month)` : ''}. ${now.income > now.spent ? `You've kept ${money(now.income - now.spent)} so far. 👏` : `Spending is ${money(now.spent - now.income)} above income so far.`}` : `No income added for ${monthLabel(m, 'name')} yet.`,
    cards: src.length ? [{ type: 'list', title: 'Income sources', rows: src.map((s) => ({ title: s.title, amount: s.amount, positive: true })) }] : [],
    chips: ['How did I receive income?', 'Compare with last month'],
  }
}

function compareAnswer(d) {
  const m = monthKey()
  const pm = shiftMonth(m, -1)
  const a = monthTotals(d, m)
  const b = monthTotals(d, pm)
  const day = Number(todayISO().slice(8))
  const bSame = sumAmt(b.ex.filter((e) => Number(e.spent_on.slice(8)) <= day))
  return {
    text: `Here's ${monthLabel(m, 'name')} so far against ${monthLabel(pm, 'name')}:`,
    cards: [{ type: 'plan', title: `${monthLabel(m, 'name')} vs ${monthLabel(pm, 'name')}`, rows: [['Income', money(a.income), money(b.income)], ['Spent', money(a.spent), money(b.spent)], ['Kept', money(a.income - a.spent), money(b.income - b.spent)]], cols: [monthLabel(m, 'short'), monthLabel(pm, 'short')] }],
    after: bSame ? `By day ${day}, you've spent ${a.spent > bSame ? `${money(a.spent - bSame)} more` : `${money(bSame - a.spent)} less`} than at the same point last month.` : undefined,
    chips: ['Where did my money go?', 'Biggest expenses'],
  }
}

function biggestAnswer(d) {
  const m = monthKey()
  const rows = d.expenses.filter((e) => e.month === m).sort((a, b) => b.amount - a.amount).slice(0, 5)
  if (!rows.length) return { text: 'No expenses this month yet.' }
  const cat = (id) => d.categories.find((c) => c.id === id)?.name || ''
  return {
    text: `Your biggest expenses in ${monthLabel(m, 'name')}:`,
    cards: [{ type: 'list', title: 'Top 5', rows: rows.map((r) => ({ title: r.title, sub: [cat(r.category_id), r.payment_method].filter(Boolean).join(' · '), amount: r.amount })) }],
    after: `Together they're ${pct(sumAmt(rows) / Math.max(1, sumAmt(d.expenses.filter((e) => e.month === m))))} of this month's spending.`,
    chips: ['How can I save more?', 'Create a budget'],
  }
}

function categoryAnswer(d, c) {
  const m = monthKey()
  const now = sumAmt(d.expenses.filter((e) => e.month === m && e.category_id === c.id))
  const prev = sumAmt(d.expenses.filter((e) => e.month === shiftMonth(m, -1) && e.category_id === c.id))
  const items = byTitle(d.expenses.filter((e) => e.month === m && e.category_id === c.id))
  return {
    text: `You've spent **${money(now)}** on ${c.name} in ${monthLabel(m, 'name')}${prev ? ` (${money(prev)} last month)` : ''}.${c.budget ? ` Budget: ${money(c.budget)}, ${now <= c.budget ? `${money(c.budget - now)} left` : `${money(now - c.budget)} over`}.` : ''}`,
    cards: items.length ? [{ type: 'list', title: `${c.name} this month`, rows: items.slice(0, 5).map((i) => ({ title: i.title, amount: i.amount })) }] : [],
    chips: [`How can I spend less on ${c.name}?`, 'Budget Planner'],
  }
}

function loansAnswer(d) {
  const pending = (d.loans || []).filter((l) => l.status === 'pending')
  return {
    text: pending.length ? `You have **${pending.length}** unpaid loan payment${pending.length > 1 ? 's' : ''} totalling **${money(sumAmt(pending))}**.` : 'All your loan payments are marked paid. 🎉',
    cards: pending.length ? [{ type: 'list', title: 'Unpaid', rows: pending.map((l) => ({ title: l.title, sub: `Due ${new Date(l.due_on).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, amount: l.amount })) }] : [],
    actions: [{ label: 'Open Loans', kind: 'navigate', to: '/loans' }],
  }
}

function balanceAnswer(d) {
  const m = monthKey()
  const t = monthTotals(d, m)
  return { text: `In ${monthLabel(m, 'name')} you've received ${money(t.income)} and spent ${money(t.spent)}, so you have **${money(t.income - t.spent)}** left${daysLeftInMonth() ? ` with ${daysLeftInMonth()} days to go` : ''}.`, chips: ['Where did my money go?', 'How can I save more?'] }
}

function helpAnswer(name) {
  return {
    text: `I'm Hisaab AI${name ? `, ${name}` : ''}. I can answer questions about your own money, privately on your phone. Try:\n\n• Where did my money go this month?\n• How can I save more?\n• Create a budget\n• Help me save Rs 50,000 in 6 months\n• How much cash did I spend?\n• Compare with last month`,
    chips: STARTERS,
  }
}

/** Work out an answer. data = useData(); name = first name. */
export function answer(question, data, { name = '' } = {}) {
  const q = question.toLowerCase().trim()
  const cats = data.categories || []
  const mentioned = cats.find((c) => new RegExp(`\\b${c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(q))
  if (/^(hi|hello|hey|salam|assalam|aoa)\b|^help\W*$|what can you (do|help)/.test(q)) return helpAnswer(name)
  if (/(spend|spent) less on|cut (down )?on|reduce/.test(q) && mentioned) return saveAnswer(data, name, mentioned)
  if (/create (a )?budget|set (a |up )?budget|suggest (a )?budget|make (a )?budget/.test(q)) return createBudgetAnswer(data)
  if (/budget/.test(q)) return budgetStatusAnswer(data)
  if (/savings plan|help me save|save (rs|pkr|\d)|plan to save|save .*\d/.test(q)) return goalPlanAnswer(data, q)
  if (/goal/.test(q)) return goalsAnswer(data)
  if (/save more|how (can|do|could) i save|saving tips|spend less|cut back/.test(q)) return saveAnswer(data, name)
  if (/cash|card|bank|jazz|easypaisa|payment method|how did i (pay|receive)/.test(q)) return paymentAnswer(data, q)
  if (/compare|last month|vs\.?|versus/.test(q)) return compareAnswer(data)
  if (/biggest|largest|most expensive|top expense|highest/.test(q)) return biggestAnswer(data)
  if (/loan|instal|owe|debt|emi/.test(q)) return loansAnswer(data)
  if (/income|earn|salary|received/.test(q)) return incomeAnswer(data)
  if (mentioned) return categoryAnswer(data, mentioned)
  if (/where|spend|spent|spending|insight|breakdown|money go/.test(q)) return spendingAnswer(data, name)
  if (/balance|left|how much (do )?i have/.test(q)) return balanceAnswer(data)
  return {
    text: "I'm not sure about that one yet. I work privately on your phone, so I stick to questions about your own money. Here are some things I can help with:",
    chips: STARTERS,
  }
}

/** Planned goal date from a number of months */
export const monthsFromNow = (n) => {
  const d = new Date()
  d.setMonth(d.getMonth() + n)
  return d.toISOString().slice(0, 10)
}
