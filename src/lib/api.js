import { raise } from './errors'
import { guestApi, isGuest } from './guest'
import { supabase } from './supabase'

const PAGE = 1000

/** Supabase caps a select at 1000 rows – page through everything. */
async function fetchAll(table, orderCol) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderCol, { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) raise(error)
    rows.push(...data)
    if (data.length < PAGE) break
  }
  return rows
}

const num = (rows) => rows.map((r) => ('amount' in r ? { ...r, amount: Number(r.amount) } : r))
const normRow = (table, r) => (table === 'categories' ? normCat(r) : table === 'goals' ? { ...r, target: Number(r.target) } : num([r])[0])
const normCat = (c) => ({ ...c, kind: c.kind || 'expense', budget: c.budget === null || c.budget === undefined ? null : Number(c.budget) })

// Tables / columns added by the 2026-12 redesign update. Until that SQL has been run, the app keeps
// working without them (goals hidden, payment methods not saved) instead of failing.
const MISSING = new Set(['42P01', 'PGRST205', 'PGRST204', '42703'])
async function optionalAll(table, orderCol) {
  try {
    return await fetchAll(table, orderCol)
  } catch (e) {
    if (MISSING.has(e.code)) return null
    throw e
  }
}
async function hasColumn(table, col) {
  const { error } = await supabase.from(table).select(col).limit(1)
  if (!error) return true
  if (MISSING.has(error.code)) return false
  raise(error)
}

export async function loadAll() {
  if (isGuest()) return guestApi.loadAll() // guest: memory only, never the database
  const [categories, expenses, incomes, loans, goals, contributions, payCol, kindCol] = await Promise.all([
    fetchAll('categories', 'sort_order'),
    fetchAll('expenses', 'spent_on'),
    fetchAll('incomes', 'received_on'),
    fetchAll('loans', 'due_on'),
    optionalAll('goals', 'created_at'),
    optionalAll('goal_contributions', 'added_on'),
    hasColumn('expenses', 'payment_method'),
    hasColumn('categories', 'kind'), // income categories (2026-12-05 update)
  ])
  return {
    categories: categories.map(normCat).sort((a, b) => a.sort_order - b.sort_order),
    expenses: num(expenses),
    incomes: num(incomes),
    loans: num(loans),
    goals: (goals || []).map((g) => ({ ...g, target: Number(g.target) })).sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '')),
    goal_contributions: num(contributions || []),
    features: { goals: goals !== null && contributions !== null, paymentMethods: payCol, incomeCategories: kindCol },
  }
}

export async function insertRow(table, row) {
  if (isGuest()) return guestApi.insertRow(table, row) // guest: memory only, never the database
  // upsert on our own id: if this add already reached the server (reply lost, sent twice) it updates
  // that same row instead of creating a duplicate
  const { data, error } = await supabase.from(table).upsert(row, { onConflict: 'id' }).select().single()
  if (error) raise(error)
  return normRow(table, data)
}

export async function updateRow(table, id, patch) {
  if (isGuest()) return guestApi.updateRow(table, id, patch) // guest: memory only, never the database
  const { data, error } = await supabase.from(table).update(patch).eq('id', id).select().single()
  if (error) raise(error)
  return normRow(table, data)
}

export async function deleteRow(table, id) {
  if (isGuest()) return guestApi.deleteRow(table, id) // guest: memory only, never the database
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) raise(error)
}

export async function insertMany(table, rows, onProgress) {
  if (isGuest()) return guestApi.insertMany(table, rows, onProgress) // guest: memory only, never the database
  const chunk = 500
  for (let i = 0; i < rows.length; i += chunk) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + chunk))
    if (error) raise(error)
    onProgress?.(Math.min(i + chunk, rows.length))
  }
}

export async function deleteIds(table, ids) {
  if (isGuest()) return guestApi.deleteIds(table, ids) // guest: memory only, never the database
  const chunk = 100 // keeps the request URL short
  for (let i = 0; i < ids.length; i += chunk) {
    const { error } = await supabase.from(table).delete().in('id', ids.slice(i, i + chunk))
    if (error) raise(error)
  }
}

export async function upsertCategories(rows) {
  if (isGuest()) return guestApi.upsertCategories(rows) // guest: memory only, never the database
  // Add only the expense categories this person doesn't have yet (names compared ignoring capitals).
  // Done in two steps instead of an "upsert on name": names are unique per kind (expense / income)
  // since the income-categories update, so there's no single name rule to upsert on.
  const { data: existing, error: e1 } = await supabase.from('categories').select('*')
  if (e1) raise(e1)
  const have = new Set(existing.filter((c) => (c.kind || 'expense') === 'expense').map((c) => c.name.toLowerCase()))
  const missing = rows.filter((r) => !have.has(r.name.toLowerCase()) && have.add(r.name.toLowerCase()))
  if (!missing.length) return []
  const { data, error } = await supabase.from('categories').insert(missing).select()
  if (error && error.code !== '23505') raise(error) // 23505: added meanwhile on another device – fine
  return (data || []).map(normCat)
}

/** Send one queued offline change. Safe to repeat: adds are upserts by id, edits/deletes by id. */
export async function syncOp({ op, table, id, row }) {
  const clean = row ? Object.fromEntries(Object.entries(row).filter(([k]) => !['_pending', 'created_at', 'user_id', 'id'].includes(k))) : null
  let res
  if (op === 'insert') res = await supabase.from(table).upsert({ ...clean, id }, { onConflict: 'id' })
  else if (op === 'update') res = await supabase.from(table).update(clean).eq('id', id) // 0 rows = deleted elsewhere: fine
  else res = await supabase.from(table).delete().eq('id', id)
  if (res.error) raise(res.error)
}
