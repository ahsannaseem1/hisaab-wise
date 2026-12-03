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
  ss.del(KEY) // fresh sample data every time
}
export function endGuest() {
  ss.del(FLAG)
  ss.del(KEY)
}

// ── Sample data: 6 months ending this month, never in the future ──
const pad = (n) => String(n).padStart(2, '0')
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `g-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`)

function seeded(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

function sampleData() {
  const rnd = seeded(20261203)
  const now = new Date()
  const cats = DEFAULT_CATEGORIES.map((c) => ({ ...c, id: uid(), budget: c.name === 'Personal' ? 25000 : c.name === 'Family' ? 60000 : null, created_at: now.toISOString() }))
  const byName = Object.fromEntries(cats.map((c) => [c.name, c.id]))
  const ITEMS = {
    Personal: [['Bike Petrol', 1500, 3500], ['KFC', 1200, 3200], ['Mobile load', 500, 1500], ['Coffee', 400, 900], ['Haircut', 800, 1200], ['Gym', 3000, 3000]],
    Family: [['Groceries', 6000, 14000], ['Electricity bill', 9000, 18000], ['Internet', 3500, 3500], ['Gas bill', 1500, 4000], ['Medicines', 1200, 5000]],
    Savings: [['Gold savings', 10000, 20000], ['Committee', 15000, 15000]],
    Others: [['Gift', 2000, 6000], ['Charity', 1000, 3000], ['Car wash', 600, 1000]],
  }
  const expenses = [], incomes = [], loans = []
  const today = now.getDate()
  for (let back = 5; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
    const lastDay = back === 0 ? today : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    const day = (n) => `${month}-${pad(Math.min(lastDay, Math.max(1, n)))}`
    const created = (n) => new Date(d.getFullYear(), d.getMonth(), Math.min(lastDay, n), 12).toISOString()
    incomes.push({ id: uid(), month, title: 'Salary', amount: 185000, received_on: day(1), created_at: created(1) })
    if (back % 2 === 0) incomes.push({ id: uid(), month, title: 'Freelance project', amount: 25000 + Math.round(rnd() * 20) * 1000, received_on: day(15), created_at: created(15) })
    for (const [cat, items] of Object.entries(ITEMS)) {
      for (const [title, min, max] of items) {
        if (rnd() < 0.25) continue
        const n = 1 + Math.floor(rnd() * lastDay)
        expenses.push({ id: uid(), month, category_id: byName[cat], title, amount: Math.round((min + rnd() * (max - min)) / 50) * 50, spent_on: day(n), created_at: created(n) })
      }
    }
    loans.push({ id: uid(), month, title: 'Car instalment', amount: 22000, status: back === 0 ? 'pending' : 'paid', due_on: day(10), created_at: created(10) })
  }
  const byDate = (col) => (a, b) => b[col].localeCompare(a[col])
  return { categories: cats, expenses: expenses.sort(byDate('spent_on')), incomes: incomes.sort(byDate('received_on')), loans: loans.sort(byDate('due_on')) }
}

// ── Storage ──
function read() {
  const raw = ss.get(KEY)
  if (raw) {
    try {
      return JSON.parse(raw)
    } catch {
      /* fall through to fresh data */
    }
  }
  const data = sampleData()
  write(data)
  return data
}
function write(data) {
  ss.set(KEY, JSON.stringify(data))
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
    if (table === 'categories' && data.categories.some((c) => c.name.toLowerCase() === row.name.toLowerCase())) throw duplicate()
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
    if (table === 'categories' && patch.name && data.categories.some((c) => c.id !== id && c.name.toLowerCase() === patch.name.toLowerCase())) throw duplicate()
    data[table][i] = { ...data[table][i], ...patch }
    write(data)
    return clone(data[table][i])
  },
  async deleteRow(table, id) {
    await tick()
    const data = read()
    data[table] = data[table].filter((r) => r.id !== id)
    if (table === 'categories') data.expenses = data.expenses.filter((e) => e.category_id !== id) // cascade, like the DB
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
      if (data.categories.some((c) => c.name.toLowerCase() === r.name.toLowerCase())) continue
      const c = { id: uid(), budget: null, created_at: new Date().toISOString(), ...r }
      data.categories.push(c)
      added.push(c)
    }
    write(data)
    return clone(added)
  },
}
