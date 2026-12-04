import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import * as api from '../lib/api'
import { getCurrency, monthKey, money, shiftMonth } from '../lib/format'
import { DEFAULT_CATEGORIES } from '../lib/palette'
import { readPref, writePref } from '../lib/storage'
import { applyOutbox, enqueue, isNetworkError, isPermanent, newId, readCache, readOutbox, writeCache, writeOutbox } from '../lib/offline'
import { supabase } from '../lib/supabase'
import { PREFS_EVENT } from '../lib/userPrefs'
import { budgetState, summarize } from '../lib/stats'
import { useAuth } from './AuthContext'

const DataCtx = createContext(null)

const STATE_KEY = { expenses: 'expenses', incomes: 'incomes', loans: 'loans', categories: 'categories', goals: 'goals', goal_contributions: 'goal_contributions' }
const EMPTY = { categories: [], expenses: [], incomes: [], loans: [], goals: [], goal_contributions: [], features: { goals: false, paymentMethods: false, incomeCategories: false } }
const NEW_COLS = ['payment_method', 'note'] // added by the redesign database update
const DATE_COL = { expenses: 'spent_on', incomes: 'received_on', loans: 'due_on' }

export function DataProvider({ children }) {
  const { user, isGuest } = useAuth()
  const userId = user?.id // the session object changes on every token refresh – the id doesn't
  const offlineOk = Boolean(userId) && !isGuest // guests never touch the database
  const uidRef = useRef(null)
  uidRef.current = offlineOk ? userId : null
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const [pending, setPending] = useState(0) // changes saved on this device, waiting to sync
  const [syncing, setSyncing] = useState(false)
  const inflight = useRef(null) // the queued change being sent right now
  const [data, setData] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [month, setMonthState] = useState(monthKey())
  const [monthDir, setMonthDir] = useState(1) // for slide animations: 1 = forward, -1 = back
  const monthRef = useRef(month)
  const setMonth = useCallback((m) => {
    if (m > monthKey()) return false // no future months
    setMonthDir(m >= monthRef.current ? 1 : -1)
    monthRef.current = m
    setMonthState(m)
    return true
  }, [])
  const [deductLoans, setDeductLoansState] = useState(() => readPref('pl:deductLoans', true))
  const seeding = useRef(false)
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  }, [data])

  const [currency, setCurrencyState] = useState(getCurrency)
  const setCurrency = (v) => {
    writePref('pl:currency', v)
    setCurrencyState(v) // re-renders every amount with the new symbol
  }

  useEffect(() => {
    const on = () => {
      setCurrencyState(getCurrency())
      setDeductLoansState(readPref('pl:deductLoans', true))
    }
    window.addEventListener(PREFS_EVENT, on)
    return () => window.removeEventListener(PREFS_EVENT, on)
  }, [])

  const setDeductLoans = (v) => {
    setDeductLoansState(v)
    writePref('pl:deductLoans', v)
  }

  // Counts local saves/deletes. A fetch that started before a write finished may not include it,
  // so its result is stale and must not overwrite what's on screen.
  const writes = useRef(0)

  // Fetch everything; on a brand-new account, create the default categories first.
  const load = useCallback(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const before = writes.current
      let next = await api.loadAll()
      if (!next.categories.length && !seeding.current) {
        seeding.current = true
        await api.upsertCategories(DEFAULT_CATEGORIES)
        next = await api.loadAll()
      }
      if (writes.current === before) return next // nothing changed while fetching
    }
    return api.loadAll()
  }, [])

  // ── Offline outbox ────────────────────────────────────────────────────────────────────────
  const queue = useCallback((op) => {
    const uid = uidRef.current
    const ops = enqueue(readOutbox(uid), { ...op, qid: newId() }, inflight.current)
    writeOutbox(uid, ops)
    setPending(ops.length)
  }, [])

  // Send queued changes, oldest first. Stops at the first network problem (tries again later).
  const flushing = useRef(null)
  const flush = useCallback(() => {
    const uid = uidRef.current
    if (!uid) return Promise.resolve(0)
    if (flushing.current) return flushing.current
    flushing.current = (async () => {
      let ops = readOutbox(uid)
      setPending(ops.length)
      if (!ops.length || navigator.onLine === false) return 0
      const { data } = await supabase.auth.getSession().catch(() => ({ data: {} }))
      if (!data?.session) return 0 // not signed in again yet (token refresh) – keep everything
      setSyncing(true)
      let sent = 0
      const rejected = []
      try {
        while (ops.length && uidRef.current === uid) {
          const op = ops[0]
          inflight.current = op
          try {
            await api.syncOp(op)
            sent++
          } catch (e) {
            if (!isPermanent(e)) break // offline / server busy / signed out: keep it for later
            rejected.push(op)
          } finally {
            inflight.current = null
          }
          // Re-read: new changes may have been queued (or merged into this one) meanwhile.
          ops = readOutbox(uid).filter((o) => o.qid !== op.qid)
          writeOutbox(uid, ops)
          setPending(ops.length)
        }
      } finally {
        setSyncing(false)
      }
      if (rejected.length)
        toast.error(`${rejected.length} offline change${rejected.length > 1 ? 's' : ''} couldn't be saved`, {
          description: 'The server rejected it (for example a category with the same name already exists).',
        })
      if (sent && !ops.length) toast.success('All changes synced', { description: `${sent} change${sent > 1 ? 's' : ''} made offline are now saved.` })
      return sent
    })().finally(() => {
      flushing.current = null
    })
    return flushing.current
  }, [])

  // Deletes waiting for their Undo window (see softRemove) – hidden from every fresh load too.
  const pendingDel = useRef(new Map())
  const hidePending = (d) => {
    if (!pendingDel.current.size) return d
    const out = { ...d }
    for (const { table, row } of pendingDel.current.values()) out[STATE_KEY[table]] = (out[STATE_KEY[table]] || []).filter((r) => r.id !== row.id)
    return out
  }

  // Sync queued changes, then fetch the latest from the server (with queued changes shown on top).
  const pull = useCallback(async () => {
    await flush()
    const next = await load()
    const uid = uidRef.current
    return hidePending(uid ? applyOutbox(next, readOutbox(uid)) : next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush, load])

  const reload = useCallback(async () => {
    try {
      setData(await pull())
    } catch (e) {
      if (!isNetworkError(e)) toast.error('Could not load your data', { description: e.message })
    } finally {
      setLoading(false)
    }
  }, [pull])

  // Visible refresh (Overview tap, pull-to-refresh, "Sync now"): pages show skeletons + a loader pill.
  const [refreshing, setRefreshing] = useState(false)
  const refreshingRef = useRef(false)
  const refresh = useCallback(async () => {
    if (refreshingRef.current) return
    refreshingRef.current = true
    setRefreshing(true)
    const started = Date.now()
    try {
      setData(await pull())
    } catch (e) {
      if (isNetworkError(e)) toast("You're offline", { description: 'Showing what’s saved on this phone. Changes sync when you’re back online.' })
      else toast.error('Could not refresh', { description: e.message })
    } finally {
      // Keep the loader up long enough to read as a refresh, not a flicker.
      setTimeout(() => {
        setRefreshing(false)
        refreshingRef.current = false
      }, Math.max(0, 700 - (Date.now() - started)))
    }
  }, [pull])

  // First load: show this user's saved copy at once (works offline), then fetch fresh data.
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const cached = offlineOk ? readCache(userId) : null
    if (cached) {
      setData(applyOutbox({ ...EMPTY, ...cached }, readOutbox(userId)))
      setLoading(false)
    } else {
      setData(EMPTY)
      setLoading(true)
    }
    if (offlineOk) setPending(readOutbox(userId).length)
    pull()
      .then((next) => !cancelled && setData(next))
      .catch((e) => {
        if (cancelled) return
        if (!isNetworkError(e)) toast.error('Could not load your data', { description: e.message })
        else if (!cached) toast.error("You're offline", { description: 'Connect to the internet once to load your data on this device.' })
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [userId, offlineOk, pull])

  // Keep the saved copy up to date (debounced – writing on every keystroke-sized change is wasteful).
  useEffect(() => {
    if (!offlineOk || loading) return
    const t = setTimeout(() => writeCache(userId, data), 400)
    return () => clearTimeout(t)
  }, [data, offlineOk, loading, userId])

  // Back online / app reopened / every 15 s while something is waiting: sync.
  useEffect(() => {
    if (!offlineOk) return
    const goOnline = () => {
      setOnline(true)
      // the session token may need a refresh first; give the network a moment to settle
      setTimeout(() => reload(), 800)
    }
    const goOffline = () => setOnline(false)
    const onShow = () => document.visibilityState === 'visible' && readOutbox(userId).length && reload()
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    document.addEventListener('visibilitychange', onShow)
    const iv = setInterval(() => navigator.onLine !== false && readOutbox(userId).length && reload(), 15000)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      document.removeEventListener('visibilitychange', onShow)
      clearInterval(iv)
    }
  }, [offlineOk, userId, reload])

  const sortRows = (table, rows) => {
    if (table === 'categories') return [...rows].sort((a, b) => a.sort_order - b.sort_order)
    if (table === 'goals') return [...rows].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''))
    if (table === 'goal_contributions') return [...rows].sort((a, b) => (b.added_on || '').localeCompare(a.added_on || '') || (b.created_at || '').localeCompare(a.created_at || ''))
    const col = DATE_COL[table]
    return [...rows].sort((a, b) => (b[col] || '').localeCompare(a[col] || '') || (b.created_at || '').localeCompare(a.created_at || ''))
  }

  const withMonth = (table, row) => {
    const col = DATE_COL[table]
    return col && row[col] ? { ...row, month: row[col].slice(0, 7) } : row
  }

  const checkBudget = useCallback(
    (row, rows, categories) => {
      const cat = categories.find((c) => c.id === row.category_id)
      if (!cat?.budget) return
      const spent = rows.filter((e) => e.month === row.month && e.category_id === cat.id).reduce((s, e) => s + e.amount, 0)
      const { level, pct } = budgetState(spent, cat.budget)
      if (level === 'over')
        toast.error(`${cat.name} is over budget`, {
          description: `${money(spent)} of ${money(cat.budget)} (${Math.round(pct * 100)}%)`,
        })
      else if (level === 'near')
        toast.warning(`${cat.name} is at ${Math.round(pct * 100)}% of its budget`, {
          description: `${money(cat.budget - spent)} left this month`,
        })
    },
    [],
  )

  // Offline (or with older changes still queued, to keep their order): save on this device.
  const saveLocal = (table, id, rest, newRowId) => {
    const key = STATE_KEY[table]
    const now = new Date().toISOString()
    let saved
    if (id) {
      queue({ op: 'update', table, id, row: rest })
      const before = dataRef.current[key].find((r) => r.id === id) || {}
      saved = { ...before, ...rest, id, _pending: true }
    } else {
      const row = { ...(table === 'loans' && !rest.status ? { status: 'pending' } : {}), ...rest, created_at: now }
      queue({ op: 'insert', table, id: newRowId, row })
      saved = { ...row, id: newRowId, _pending: true }
    }
    if (navigator.onLine !== false) setTimeout(() => reload(), 300) // online but behind: catch up
    return saved
  }

  const save = useCallback(
    async (table, row, { id: draft } = {}) => {
      const key = STATE_KEY[table]
      const { id, ...rest } = withMonth(table, row)
      // Before the database update has been run, don't send the new columns (they'd be rejected).
      if (!dataRef.current.features?.paymentMethods) for (const c of NEW_COLS) delete rest[c]
      // Before the income-categories database update: categories are all expense ones, incomes have none
      if (!dataRef.current.features?.incomeCategories) {
        if (table === 'categories') delete rest.kind
        if (table === 'incomes') delete rest.category_id
      }
      // Our own id for a new row (the form's draft id when it has one): sending the same add twice
      // – double tap, retry, lost reply, offline sync – updates that one row instead of making another.
      const newRowId = id ? null : draft || newId()
      writes.current++
      let saved
      const uid = uidRef.current
      if (uid && (navigator.onLine === false || readOutbox(uid).length)) {
        saved = saveLocal(table, id, rest, newRowId)
        writes.current++
      } else {
        try {
          saved = await (id ? api.updateRow(table, id, rest) : api.insertRow(table, { ...rest, id: newRowId }))
        } catch (e) {
          if (!uid || !isNetworkError(e)) throw e
          saved = saveLocal(table, id, rest, newRowId) // connection dropped: keep it on the phone
        } finally {
          writes.current++
        }
      }
      const merge = (rows) => (id ? rows.map((r) => (r.id === id ? saved : r)) : [saved, ...rows.filter((r) => r.id !== saved.id)])
      setData((d) => ({ ...d, [key]: sortRows(table, merge(d[key])) }))
      if (table === 'expenses') {
        const d = dataRef.current
        checkBudget(saved, merge(d.expenses), d.categories)
      }
      return saved
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [checkBudget, queue, reload],
  )

  const remove = useCallback(
    async (table, id) => {
      const key = STATE_KEY[table]
      writes.current++
      const uid = uidRef.current
      const local = () => {
        queue({ op: 'delete', table, id })
        if (navigator.onLine !== false) setTimeout(() => reload(), 300)
      }
      if (uid && (navigator.onLine === false || readOutbox(uid).length)) {
        local()
        writes.current++
      } else {
        try {
          await api.deleteRow(table, id)
        } catch (e) {
          if (!uid || !isNetworkError(e)) throw e
          local()
        } finally {
          writes.current++
        }
      }
      setData((d) => {
        const next = { ...d, [key]: d[key].filter((r) => r.id !== id) }
        // Deleting a category cascades to its expenses in the DB – mirror that locally.
        if (table === 'categories') {
          next.expenses = d.expenses.filter((e) => e.category_id !== id)
          next.incomes = d.incomes.map((r) => (r.category_id === id ? { ...r, category_id: null } : r)) // income stays, uncategorised
        }
        if (table === 'goals') next.goal_contributions = d.goal_contributions.filter((c) => c.goal_id !== id)
        return next
      })
    },
    [queue, reload],
  )

  // Swipe-to-delete with Undo: the row disappears (and totals update) at once; the real delete runs
  // only when the 5-second Undo window ends – or straight away if the app is being closed.
  const [undo, setUndo] = useState(null) // { id, title }
  const commitDelete = useCallback(
    (id) => {
      const p = pendingDel.current.get(id)
      if (!p) return
      clearTimeout(p.timer)
      pendingDel.current.delete(id)
      setUndo((u) => (u?.id === id ? null : u))
      remove(p.table, p.row.id).catch((e) => {
        toast.error(`Couldn't delete ${p.row.title}`, { description: e.message })
        setData((d) => ({ ...d, [STATE_KEY[p.table]]: sortRows(p.table, [p.row, ...d[STATE_KEY[p.table]]]) }))
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [remove],
  )
  const softRemove = useCallback(
    (table, row) => {
      const id = `${table}:${row.id}`
      const key = STATE_KEY[table]
      setData((d) => ({ ...d, [key]: d[key].filter((r) => r.id !== row.id) }))
      const timer = setTimeout(() => commitDelete(id), 5000)
      pendingDel.current.set(id, { table, row, timer })
      setUndo({ id, title: row.title })
    },
    [commitDelete],
  )
  const undoDelete = useCallback((id) => {
    const p = pendingDel.current.get(id)
    if (!p) return
    clearTimeout(p.timer)
    pendingDel.current.delete(id)
    setData((d) => ({ ...d, [STATE_KEY[p.table]]: sortRows(p.table, [p.row, ...d[STATE_KEY[p.table]].filter((r) => r.id !== p.row.id)]) }))
    setUndo(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const flushAll = () => [...pendingDel.current.keys()].forEach(commitDelete)
    window.addEventListener('pagehide', flushAll)
    return () => window.removeEventListener('pagehide', flushAll)
  }, [commitDelete])

  // Expense categories are what budgets, insights and the spending chart use; income ones are separate.
  const expenseCats = useMemo(() => data.categories.filter((c) => c.kind !== 'income'), [data.categories])
  const incomeCats = useMemo(() => data.categories.filter((c) => c.kind === 'income'), [data.categories])
  const summary = useMemo(() => summarize({ month, ...data, categories: expenseCats, deductLoans }), [month, data, expenseCats, deductLoans])

  const value = {
    ...data,
    categories: expenseCats,
    incomeCategories: incomeCats,
    allCategories: data.categories,
    loading,
    refreshing,
    busy: loading || refreshing,
    refresh,
    month,
    monthDir,
    setMonth,
    stepMonth: (d) => setMonth(shiftMonth(month, d)),
    isCurrentMonth: month >= monthKey(),
    deductLoans,
    setDeductLoans,
    currency,
    setCurrency,
    summary,
    save,
    remove,
    reload,
    softRemove,
    undoDelete,
    undo,
    online,
    pending,
    syncing,
  }
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useData = () => useContext(DataCtx)
