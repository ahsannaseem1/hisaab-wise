import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Clock, Loader2, Trash2 } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import AmountInput from './AmountInput'
import { celebrate } from '../lib/celebrate'
import { sounds } from '../lib/sound'
import { cleanAmount } from '../lib/amount'
import { MAX_AMOUNT } from '../lib/errors'
import { checkDate, checkTitle } from '../lib/validate'
import { defaultDateFor, getCurrency, monthLabel, money, parseAmount, todayISO } from '../lib/format'
import { iconFor } from '../lib/icons'
import { seriesColor } from '../lib/palette'
import Sheet from './Sheet'
import Tick from './Tick'

const TYPES = [
  { key: 'expenses', label: 'Expense', dateCol: 'spent_on' },
  { key: 'incomes', label: 'Income', dateCol: 'received_on' },
  { key: 'loans', label: 'Loan', dateCol: 'due_on' },
]

const EntryCtx = createContext(null)
// eslint-disable-next-line react-refresh/only-export-components
export const useEntrySheet = () => useContext(EntryCtx)

export function EntrySheetProvider({ children }) {
  const [state, setState] = useState({ open: false, type: 'expenses', row: null, preset: null, nonce: 0 })
  const open = useCallback((type = 'expenses', row = null, preset = null) => setState((s) => ({ open: true, type, row, preset, nonce: s.nonce + 1 })), [])
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), [])
  return (
    <EntryCtx.Provider value={{ open }}>
      {children}
      <Sheet open={state.open} onClose={close} title={state.row ? 'Edit entry' : 'New entry'}>
        <EntryForm key={state.nonce} {...state} onDone={close} />
      </Sheet>
    </EntryCtx.Provider>
  )
}

function EntryForm({ type: initialType, row, preset, onDone }) {
  const { categories, expenses, incomes, loans, month, setMonth, save, remove } = useData()
  const { theme } = useTheme()
  const [type, setType] = useState(initialType)
  const meta = TYPES.find((t) => t.key === type)
  const [amount, setAmount] = useState(row ? cleanAmount(String(row.amount)) : '')
  const [title, setTitle] = useState(row?.title ?? (initialType === 'incomes' ? 'Salary' : ''))
  const [categoryId, setCategoryId] = useState(row?.category_id ?? preset?.categoryId ?? categories[0]?.id)
  const [status, setStatus] = useState(row?.status ?? 'pending')
  const [date, setDate] = useState(row?.[meta.dateCol] ?? defaultDateFor(month))
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')

  // Frequent titles → one-tap suggestions (e.g. "Bike Petrol").
  const suggestions = useMemo(() => {
    const src = type === 'expenses' ? expenses : type === 'incomes' ? incomes : loans
    const counts = new Map()
    for (const r of src) {
      const k = r.title.trim()
      const cur = counts.get(k.toLowerCase()) || { title: k, n: 0, category_id: r.category_id }
      cur.n++
      counts.set(k.toLowerCase(), cur)
    }
    return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 8)
  }, [type, expenses, incomes, loans])

  const filtered = title
    ? suggestions.filter((s) => s.title.toLowerCase().includes(title.toLowerCase()) && s.title.toLowerCase() !== title.toLowerCase())
    : suggestions

  const submit = async (e) => {
    e?.preventDefault()
    const n = parseAmount(amount)
    if (!(n > 0)) return setError('Enter an amount greater than 0')
    if (n > MAX_AMOUNT) return setError('That amount is too large')
    const titleErr = checkTitle(title)
    if (titleErr) return setError(titleErr)
    const dateErr = checkDate(date)
    if (dateErr) return setError(dateErr)
    if (type === 'expenses' && !categoryId) return setError('Pick a category')
    setError('')
    setBusy(true)
    try {
      const base = { title: title.trim(), amount: n, [meta.dateCol]: date }
      if (row) base.id = row.id
      if (type === 'expenses') base.category_id = categoryId
      if (type === 'loans') base.status = status
      await save(type, base)
      // The funky moment: new income / expense → celebration; loans and edits → gentle chime
      const celebrating = !row && (type === 'incomes' || type === 'expenses')
      // start just after the save has re-drawn the page, so the two don't compete for the same frames
      if (celebrating) setTimeout(() => celebrate(type === 'incomes' ? 'income' : 'expense', n), 90)
      else sounds.success()
      // Saved into a month that isn't on screen? Say where it went and offer to jump there.
      const savedMonth = date.slice(0, 7)
      if (savedMonth !== month)
        toast.success(`${row ? 'Updated' : 'Added'} ${title.trim()} in ${monthLabel(savedMonth)}`, {
          description: `${money(n)} · you're viewing ${monthLabel(month)}`,
          action: { label: `Show ${monthLabel(savedMonth, 'name')}`, onClick: () => setMonth(savedMonth) },
          duration: 8000,
        })
      else if (!celebrating) toast.success(`${row ? 'Updated' : 'Added'} ${title.trim()}`, { description: money(n) }) // the celebration already says it
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (!confirmDelete) return setConfirmDelete(true)
    setBusy(true)
    try {
      await remove(type, row.id)
      sounds.remove()
      toast.success(`Deleted ${row.title}`)
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="entry-form">
      {!row && (
        <div className="segmented" role="tablist">
          {TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={type === t.key}
              className={type === t.key ? 'active' : ''}
              onClick={() => {
                setType(t.key)
                if (t.key === 'incomes' && !title) setTitle('Salary')
                if (t.key !== 'incomes' && title === 'Salary') setTitle('')
              }}
            >
              {type === t.key && <motion.span layoutId="seg-pill" className="segmented-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span>{t.label}</span>
              <Tick />
            </button>
          ))}
        </div>
      )}

      <AmountInput value={amount} onChange={setAmount} currency={getCurrency()} autoFocus={!row} />

      <div className="field">
        <label htmlFor="entry-title">What was it?</label>
        <input
          id="entry-title"
          className="input"
          placeholder={type === 'expenses' ? 'e.g. Bike Petrol' : type === 'incomes' ? 'e.g. Salary' : 'e.g. Car loan'}
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
        />
        {filtered.length > 0 && (
          <div className="chips-scroll">
            {filtered.map((s) => (
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                key={s.title}
                className="chip"
                onClick={() => {
                  setTitle(s.title)
                  if (type === 'expenses' && s.category_id) setCategoryId(s.category_id)
                }}
              >
                {s.title}
                <Tick />
              </motion.button>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence initial={false} mode="wait">
        {type === 'expenses' && (
          <motion.div key="cat" className="field" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <label>Category</label>
            <div className="cat-picker">
              {categories.map((c) => {
                const Icon = iconFor(c.icon)
                const col = seriesColor(c.color, theme)
                const active = categoryId === c.id
                return (
                  <motion.button
                    whileTap={{ scale: 0.93 }}
                    type="button"
                    key={c.id}
                    className={`cat-option ${active ? 'active' : ''}`}
                    style={{ '--c': col }}
                    onClick={() => setCategoryId(c.id)}
                    aria-pressed={active}
                  >
                    <Icon size={16} /> {c.name}
                    <Tick />
                  </motion.button>
                )
              })}
            </div>
          </motion.div>
        )}
        {type === 'loans' && (
          <motion.div key="status" className="field" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <label>Status</label>
            <div className="status-picker">
              {[
                { v: 'pending', label: 'Pending', Icon: Clock },
                { v: 'paid', label: 'Paid', Icon: CheckCircle2 },
              ].map(({ v, label, Icon }) => (
                <button type="button" key={v} className={`status-option ${v} ${status === v ? 'active' : ''}`} onClick={() => setStatus(v)} aria-pressed={status === v}>
                  <Icon size={16} /> {label}
                  <Tick />
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="field">
        <label htmlFor="entry-date">Date</label>
        <input id="entry-date" type="date" className="input" min="2000-01-01" max={todayISO()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>

      <AnimatePresence>
        {error && (
          <motion.p className="form-error" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }} exit={{ opacity: 0 }}>
            {error}
          </motion.p>
        )}
      </AnimatePresence>

      <div className="form-actions">
        {row && (
          <motion.button whileTap={{ scale: 0.95 }} type="button" className={`btn btn-danger ${confirmDelete ? 'confirm' : ''}`} onClick={doDelete} disabled={busy}>
            <Trash2 size={18} /> {confirmDelete ? 'Tap to confirm' : 'Delete'}
            <Tick />
          </motion.button>
        )}
        <motion.button whileTap={{ scale: 0.97 }} type="submit" className="btn btn-primary grow" disabled={busy}>
          {busy ? <Loader2 className="spin" size={18} /> : row ? 'Save changes' : `Add ${meta.label.toLowerCase()}`}
          <Tick />
        </motion.button>
      </div>
    </form>
  )
}
