// Offline support for signed-in users (guests never touch the database, so they don't need it).
//
// • Cache: the last data seen for each user is kept on this device, so the app opens instantly and
//   works with no connection.
// • Outbox: changes made while offline (add / edit / delete) are queued on this device, shown right
//   away, and sent to the database in order as soon as the internet is back. If the same item was
//   changed somewhere else meanwhile, the latest change wins.
// Everything is stored per user (keys include the user id), in localStorage.

const CACHE = (uid) => `hw:cache:${uid}`
const OUTBOX = (uid) => `hw:outbox:${uid}`

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false // storage full or blocked
  }
}

export const readCache = (uid) => read(CACHE(uid), null)
export const writeCache = (uid, data) => write(CACHE(uid), data)
export const clearCache = (uid) => {
  try {
    localStorage.removeItem(CACHE(uid))
  } catch {
    /* ignore */
  }
}

export const readOutbox = (uid) => read(OUTBOX(uid), [])
export const writeOutbox = (uid, ops) => write(OUTBOX(uid), ops)

/** True when an error means "couldn't reach the server" (so the change should wait, not fail). */
export function isNetworkError(e) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const msg = `${e?.message || ''} ${e?.cause?.message || ''} ${e?.cause?.details || ''}`
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|internet connection appears to be offline|aborted/i.test(msg)
}

export const newId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

/**
 * Add a change to the outbox, merging it with earlier changes to the same item:
 * edits to an item that was added offline are folded into the add; deleting an item that was added
 * offline simply removes it from the queue (the server never needs to hear about it).
 */
export function enqueue(ops, op, inflight = null) {
  const next = ops.map((o) => ({ ...o }))
  const same = (o) => o.table === op.table && o.id === op.id
  if (op.op === 'insert') {
    // the same add queued twice (one id) stays one add
    const dup = next.find((o) => same(o) && o.op === 'insert')
    if (dup) {
      dup.row = { ...dup.row, ...op.row }
      dup.qid = op.qid
      return next
    }
    return [...next, op]
  }
  if (op.op === 'update') {
    const ins = next.find((o) => same(o) && o.op === 'insert')
    if (ins) {
      ins.row = { ...ins.row, ...op.row }
      ins.qid = op.qid // a "new" change: if the old version is being sent right now, this one still goes
      return next
    }
    const upd = next.find((o) => same(o) && o.op === 'update')
    if (upd) {
      upd.row = { ...upd.row, ...op.row }
      upd.qid = op.qid
      return next
    }
    return [...next, op]
  }
  // delete
  // An add that is being sent right now may already be on the server, so the delete must still go.
  const hadInsert = next.some((o) => same(o) && o.op === 'insert') && !(inflight && inflight.table === op.table && inflight.id === op.id)
  let rest = next.filter((o) => !same(o))
  // A category's expenses go with it (the database cascades) – drop their queued changes too.
  if (op.table === 'categories') rest = rest.filter((o) => !(o.table === 'expenses' && o.row?.category_id === op.id && o.op === 'insert'))
  if (op.table === 'goals') rest = rest.filter((o) => !(o.table === 'goal_contributions' && o.row?.goal_id === op.id && o.op === 'insert'))
  return hadInsert ? rest : [...rest, op]
}

const DATE_COL = { expenses: 'spent_on', incomes: 'received_on', loans: 'due_on' }

/** Show queued changes on top of data from the server (or the cache). Queued rows get `_pending`. */
export function applyOutbox(data, ops) {
  if (!ops.length) return data
  const out = { ...data }
  for (const o of ops) {
    const rows = out[o.table] || []
    if (o.op === 'insert') {
      out[o.table] = rows.some((r) => r.id === o.id) ? rows.map((r) => (r.id === o.id ? { ...r, ...o.row, _pending: true } : r)) : [{ ...o.row, id: o.id, _pending: true }, ...rows]
    } else if (o.op === 'update') {
      out[o.table] = rows.map((r) => (r.id === o.id ? { ...r, ...o.row, _pending: true } : r))
    } else {
      out[o.table] = rows.filter((r) => r.id !== o.id)
      if (o.table === 'categories') {
        out.expenses = (out.expenses || []).filter((e) => e.category_id !== o.id)
        out.incomes = (out.incomes || []).map((r) => (r.category_id === o.id ? { ...r, category_id: null } : r))
      }
      if (o.table === 'goals') out.goal_contributions = (out.goal_contributions || []).filter((c) => c.goal_id !== o.id)
    }
  }
  for (const t of Object.keys(DATE_COL)) {
    const col = DATE_COL[t]
    if (out[t]) out[t] = [...out[t]].sort((a, b) => (b[col] || '').localeCompare(a[col] || '') || (b.created_at || '').localeCompare(a.created_at || ''))
  }
  if (out.categories) out.categories = [...out.categories].sort((a, b) => a.sort_order - b.sort_order)
  return out
}

/** Data errors that will never succeed on retry (the change is dropped and the user told). */
export function isPermanent(e) {
  const code = e?.code || e?.cause?.code || ''
  return /^(22|23)/.test(code) || code === 'PGRST204' || code === '42703'
}
