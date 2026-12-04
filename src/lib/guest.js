// Guest mode: a full app experience with sample data that NEVER touches the database.
// Everything lives in this browser tab (sessionStorage) and is wiped on exit or when the tab closes.

import { DEFAULT_CATEGORIES } from './palette'

const KEY = 'pl:guest-data'
const FLAG = 'pl:guest'
export const GUEST_EMAIL = 'guest@hisaabwise.invalid'

const ss = {
  get: (k) => {
    try {
      return sessionStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k, v) => {
    try {
      sessionStorage.setItem(k, v)
    } catch {
      /* private mode – data just won't survive a refresh */
    }
  },
  del: (k) => {
    try {
      sessionStorage.removeItem(k)
    } catch {
      /* ignore */
    }
  },
}

export const isGuest = () => ss.get(FLAG) === '1'
export function startGuest() {
  ss.set(FLAG, '1')
  ss.del(KEY) // (older versions kept data here)
  memory = null // fresh sample data every time
}
export function endGuest() {
  ss.del(FLAG)
  ss.del(KEY)
  memory = null
}

// ── Sample data: 6 months ending this month, never in the future ──
const pad = (n) => String(n).padStart(2, '0')
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `g-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`)

function seeded(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

const CATS = [
  ['Food', 'food', '#eb6834', 30000],
  ['Shopping', 'shopping', '#e87ba4', 15000],
  ['Transport', 'car', '#2a78d6', 12000],
  ['Bills', 'bills', '#eda100', 28000],
  ['Health', 'health', '#e34948', null],
  ['Education', 'education', '#6250d6', null],
  ['Fun', 'games', '#1baf7a', 8000],
  ['Family', 'home', '#008300', null],
  ['Personal', 'user', '#2a78d6', null],
  ['Savings', 'piggy', '#1baf7a', null],
  ['Others', 'shapes', '#eda100', null],
]
// [category, title, min, max, chance per month, payment methods, merchants]
const ITEMS = [
  ['Food', 'Groceries', 6000, 12000, 1, ['Debit card', 'Cash'], ['Imtiaz Super', 'Al-Fatah', 'Chase Up']],
  ['Food', 'Groceries', 3000, 7000, 0.9, ['Cash', 'Debit card'], ['Imtiaz Super', 'Carrefour']],
  ['Food', 'KFC', 1800, 3600, 0.8, ['Debit card', 'JazzCash'], ['KFC Gulberg']],
  ['Food', 'Chai & paratha', 300, 700, 0.9, ['Cash'], ['Dhaba']],
  ['Food', 'Foodpanda order', 1500, 3200, 0.7, ['Credit card', 'JazzCash'], ['Foodpanda']],
  ['Shopping', 'Clothes', 4000, 9000, 0.5, ['Credit card'], ['Outfitters', 'Khaadi']],
  ['Shopping', 'Daraz order', 1500, 6000, 0.6, ['Easypaisa', 'Debit card'], ['Daraz']],
  ['Transport', 'Bike petrol', 2500, 4500, 1, ['Cash'], ['PSO pump', 'Shell']],
  ['Transport', 'Careem ride', 400, 1200, 0.8, ['JazzCash', 'Cash'], ['Careem']],
  ['Bills', 'Electricity bill', 9000, 18000, 1, ['Bank transfer', 'JazzCash'], ['LESCO']],
  ['Bills', 'Internet', 3500, 3500, 1, ['Bank transfer'], ['Nayatel']],
  ['Bills', 'Gas bill', 1500, 4000, 1, ['JazzCash'], ['SNGPL']],
  ['Bills', 'Mobile load', 500, 1500, 1, ['Easypaisa'], ['Jazz']],
  ['Health', 'Medicines', 1200, 5000, 0.6, ['Cash'], ['D. Watson']],
  ['Education', 'Online course', 3000, 6000, 0.3, ['Credit card'], ['Udemy']],
  ['Education', 'Books', 1000, 3000, 0.3, ['Cash'], ['Liberty Books']],
  ['Fun', 'Cinema', 1500, 3000, 0.5, ['Debit card'], ['Cinepax']],
  ['Family', 'Gift for Ammi', 3000, 8000, 0.4, ['Cash'], ['']],
  ['Personal', 'Haircut', 800, 1500, 0.8, ['Cash'], ['Toni & Guy']],
  ['Others', 'Charity', 1000, 3000, 0.7, ['Cash', 'JazzCash'], ['Edhi']],
]

function sampleData() {
  const rnd = seeded(20261203)
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
  const now = new Date()
  const iso = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
  const cats = CATS.map(([name, icon, color, budget], i) => ({ id: uid(), kind: 'expense', name, icon, color, budget, sort_order: i, created_at: now.toISOString() }))
  const byName = Object.fromEntries(cats.map((c) => [c.name, c.id]))
  // income categories the sample salary / freelance income use
  const salaryCat = { id: uid(), kind: 'income', name: 'Salary', icon: 'briefcase', color: '#2a78d6', budget: null, sort_order: 0, created_at: now.toISOString() }
  const freelanceCat = { id: uid(), kind: 'income', name: 'Freelance', icon: 'laptop', color: '#6250d6', budget: null, sort_order: 1, created_at: now.toISOString() }
  cats.push(salaryCat, freelanceCat)
  const expenses = [], incomes = [], loans = []
  const today = now.getDate()
  for (let back = 5; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
    const lastDay = back === 0 ? today : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    const day = (n) => `${month}-${pad(Math.min(lastDay, Math.max(1, n)))}`
    const created = (n, h = 12) => {
      const dt = new Date(d.getFullYear(), d.getMonth(), Math.min(lastDay, n), h, Math.floor(rnd() * 60))
      // never later than now (today's entries would otherwise sort above what you just added)
      return (dt > now ? new Date(now.getTime() - (5 + Math.floor(rnd() * 90)) * 60000) : dt).toISOString()
    }
    incomes.push({ id: uid(), month, category_id: salaryCat.id, title: 'Salary', amount: 185000, received_on: day(1), payment_method: 'Bank transfer', note: 'Acme Pvt Ltd', created_at: created(1, 9) })
    if (back % 2 === 0) incomes.push({ id: uid(), month, category_id: freelanceCat.id, title: 'Freelance project', amount: 25000 + Math.round(rnd() * 20) * 1000, received_on: day(15), payment_method: pick(['JazzCash', 'Bank transfer']), note: 'Upwork client', created_at: created(15, 18) })
    for (const [cat, title, min, max, chance, methods, merchants] of ITEMS) {
      if (rnd() > chance) continue
      const n = 1 + Math.floor(rnd() * lastDay)
      expenses.push({ id: uid(), month, category_id: byName[cat], title, amount: Math.round((min + rnd() * (max - min)) / 50) * 50, spent_on: day(n), payment_method: pick(methods), note: pick(merchants) || null, created_at: created(n, 9 + Math.floor(rnd() * 12)) })
    }
    if (back > 0) loans.push({ id: uid(), month, title: 'Car instalment', amount: 22000, status: 'paid', due_on: day(10), payment_method: 'Bank transfer', created_at: created(10) })
  }
  // This month: Food close to its budget, so the budget alert shows
  const thisMonth = iso(now).slice(0, 7)
  const foodNow = expenses.filter((e) => e.month === thisMonth && e.category_id === byName.Food).reduce((s, e) => s + e.amount, 0)
  if (foodNow < 27500) expenses.push({ id: uid(), month: thisMonth, category_id: byName.Food, title: 'Groceries', amount: 27500 - foodNow, spent_on: iso(now), payment_method: 'Debit card', note: 'Imtiaz Super', created_at: new Date().toISOString() })
  // This month's car instalment is still pending (shows as a bill to pay)
  loans.push({ id: uid(), month: thisMonth, title: 'Car instalment', amount: 22000, status: 'pending', due_on: iso(now), payment_method: null, note: 'Meezan Bank', created_at: now.toISOString() })
  // Savings goals with contributions over the last months
  const goals = [
    { id: uid(), name: 'Emergency Fund', icon: 'shield', color: '#28AC54', target: 300000, target_date: `${now.getFullYear() + 1}-06-30`, created_at: new Date(now.getFullYear(), now.getMonth() - 5, 2).toISOString() },
    { id: uid(), name: 'Trip to Hunza', icon: 'travel', color: '#2480B0', target: 150000, target_date: `${now.getFullYear() + 1}-04-15`, created_at: new Date(now.getFullYear(), now.getMonth() - 4, 2).toISOString() },
    { id: uid(), name: 'New Laptop', icon: 'laptop', color: '#7044D4', target: 250000, target_date: `${now.getFullYear() + 1}-02-28`, created_at: new Date(now.getFullYear(), now.getMonth() - 3, 2).toISOString() },
  ]
  const plan = [[192000, 6], [72000, 5], [147500, 4]]
  const goal_contributions = []
  goals.forEach((g, gi) => {
    const [total, months] = plan[gi]
    const each = Math.round(total / months / 500) * 500
    for (let k = 0; k < months; k++) {
      const dt = new Date(now.getFullYear(), now.getMonth() - (months - 1 - k), Math.min(today, 3 + gi))
      const amount = k === months - 1 ? total - each * (months - 1) : each
      goal_contributions.push({ id: uid(), goal_id: g.id, amount, added_on: iso(dt), created_at: dt.toISOString() })
    }
  })
  const byDate = (col) => (a, b) => b[col].localeCompare(a[col])
  return {
    categories: cats,
    expenses: expenses.sort(byDate('spent_on')),
    incomes: incomes.sort(byDate('received_on')),
    loans: loans.sort(byDate('due_on')),
    goals,
    goal_contributions: goal_contributions.sort(byDate('added_on')),
    features: { goals: true, paymentMethods: true, incomeCategories: true },
  }
}

// ── Storage: in memory only. A reload or Exit brings back the original sample data, and nothing is
//    written to localStorage / sessionStorage / IndexedDB (only the "I'm a guest" flag, so a reload
//    stays in the demo). ──
let memory = null
function read() {
  if (!memory) memory = sampleData()
  return memory
}
function write(data) {
  memory = data
}
const clone = (x) => JSON.parse(JSON.stringify(x))
const tick = () => new Promise((r) => setTimeout(r, 120)) // feels like a network round-trip

const duplicate = () => Object.assign(new Error('That already exists.'), { code: '23505' })

// ── Same API as lib/api.js, answered from memory ──
export const guestApi = {
  async loadAll() {
    await tick()
    return clone(read())
  },
  async insertRow(table, row) {
    await tick()
    const data = read()
    // same id again (sent twice): update that row, never add a second one
    const at = row.id ? data[table].findIndex((r) => r.id === row.id) : -1
    if (at >= 0) {
      data[table][at] = { ...data[table][at], ...row }
      write(data)
      return clone(data[table][at])
    }
    if (table === 'categories' && data.categories.some((c) => (c.kind || 'expense') === (row.kind || 'expense') && c.name.toLowerCase() === row.name.toLowerCase())) throw duplicate()
    const saved = { id: uid(), created_at: new Date().toISOString(), ...(table === 'loans' && !row.status ? { status: 'pending' } : {}), ...row }
    data[table].unshift(saved)
    write(data)
    return clone(saved)
  },
  async updateRow(table, id, patch) {
    await tick()
    const data = read()
    const i = data[table].findIndex((r) => r.id === id)
    if (i < 0) throw new Error('Not found')
    const kindOf = (c) => c.kind || 'expense'
    if (table === 'categories' && patch.name && data.categories.some((c) => c.id !== id && kindOf(c) === kindOf(data.categories[i]) && c.name.toLowerCase() === patch.name.toLowerCase())) throw duplicate()
    data[table][i] = { ...data[table][i], ...patch }
    write(data)
    return clone(data[table][i])
  },
  async deleteRow(table, id) {
    await tick()
    const data = read()
    data[table] = data[table].filter((r) => r.id !== id)
    if (table === 'categories') {
      data.expenses = data.expenses.filter((e) => e.category_id !== id) // cascade, like the DB
      data.incomes = data.incomes.map((r) => (r.category_id === id ? { ...r, category_id: null } : r)) // income stays
    }
    if (table === 'goals') data.goal_contributions = data.goal_contributions.filter((c) => c.goal_id !== id)
    write(data)
  },
  async insertMany(table, rows, onProgress) {
    const data = read()
    data[table].unshift(...rows.map((r) => ({ id: uid(), created_at: new Date().toISOString(), ...r })))
    write(data)
    onProgress?.(rows.length)
  },
  async deleteIds(table, ids) {
    const data = read()
    const drop = new Set(ids)
    data[table] = data[table].filter((r) => !drop.has(r.id))
    write(data)
  },
  async upsertCategories(rows) {
    const data = read()
    const added = []
    for (const r of rows) {
      if (data.categories.some((c) => (c.kind || 'expense') === (r.kind || 'expense') && c.name.toLowerCase() === r.name.toLowerCase())) continue
      const c = { id: uid(), kind: 'expense', budget: null, created_at: new Date().toISOString(), ...r }
      data.categories.push(c)
      added.push(c)
    }
    write(data)
    return clone(added)
  },
}
