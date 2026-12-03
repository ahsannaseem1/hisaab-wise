import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import * as api from '../lib/api'
import { getCurrency, monthKey, money, shiftMonth } from '../lib/format'
import { DEFAULT_CATEGORIES } from '../lib/palette'
import { readPref, writePref } from '../lib/storage'
import { PREFS_EVENT } from '../lib/userPrefs'
import { budgetState, summarize } from '../lib/stats'
import { useAuth } from './AuthContext'

const DataCtx = createContext(null)

const STATE_KEY = { expenses: 'expenses', incomes: 'incomes', loans: 'loans', categories: 'categories' }
const DATE_COL = { expenses: 'spent_on', incomes: 'received_on', loans: 'due_on' }

export function DataProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id // the session object changes on every token refresh – the id doesn't
  const [data, setData] = useState({ categories: [], expenses: [], incomes: [], loans: [] })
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

  const reload = useCallback(async () => {
    try {
      setData(await load())
    } catch (e) {
      toast.error('Could not load your data', { description: e.message })
    } finally {
      setLoading(false)
    }
  }, [load])

  // Visible refresh (Overview tap, pull-to-refresh, "Sync now"): pages show skeletons + a loader pill.
  const [refreshing, setRefreshing] = useState(false)
  const refreshingRef = useRef(false)
  const refresh = useCallback(async () => {
    if (refreshingRef.current) return
    refreshingRef.current = true
    setRefreshing(true)
    const started = Date.now()
    try {
      setData(await load())
    } catch (e) {
      toast.error('Could not refresh', { description: e.message })
    } finally {
      // Keep the loader up long enough to read as a refresh, not a flicker.
      setTimeout(() => {
        setRefreshing(false)
        refreshingRef.current = false
      }, Math.max(0, 700 - (Date.now() - started)))
    }
  }, [load])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    load()
      .then((next) => !cancelled && setData(next))
      .catch((e) => !cancelled && toast.error('Could not load your data', { description: e.message }))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [userId, load])

  const sortRows = (table, rows) => {
    if (table === 'categories') return [...rows].sort((a, b) => a.sort_order - b.sort_order)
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

  const save = useCallback(
    async (table, row) => {
      const key = STATE_KEY[table]
      const { id, ...rest } = withMonth(table, row)
      writes.current++
      const saved = await (id ? api.updateRow(table, id, rest) : api.insertRow(table, rest)).finally(() => writes.current++)
      const merge = (rows) => (id ? rows.map((r) => (r.id === id ? saved : r)) : [saved, ...rows])
      setData((d) => ({ ...d, [key]: sortRows(table, merge(d[key])) }))
      if (table === 'expenses') {
        const d = dataRef.current
        checkBudget(saved, merge(d.expenses), d.categories)
      }
      return saved
    },
    [checkBudget],
  )

  const remove = useCallback(async (table, id) => {
    const key = STATE_KEY[table]
    writes.current++
    await api.deleteRow(table, id).finally(() => writes.current++)
    setData((d) => {
      const next = { ...d, [key]: d[key].filter((r) => r.id !== id) }
      // Deleting a category cascades to its expenses in the DB – mirror that locally.
      if (table === 'categories') next.expenses = d.expenses.filter((e) => e.category_id !== id)
      return next
    })
  }, [])

  const summary = useMemo(() => summarize({ month, ...data, deductLoans }), [month, data, deductLoans])

  const value = {
    ...data,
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
  }
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useData = () => useContext(DataCtx)
