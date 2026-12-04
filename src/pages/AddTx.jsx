import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, CheckCircle2, ChevronRight, Clock, HandCoins, Loader2, MoreHorizontal, ScanLine, Sparkles, StickyNote, X } from 'lucide-react'
import { createElement, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { cleanAmount, formatAmount } from '../lib/amount'
import { SUGGESTED_INCOME_CATEGORIES, guessCategoryName, guessIncomeName, matchCategory } from '../lib/categorize'
import { layoutList, useCatLayout } from '../lib/catLayout'
import { MAX_AMOUNT } from '../lib/errors'
import { defaultDateFor, getCurrency, monthLabel, money, parseAmount, todayISO } from '../lib/format'
import { iconFor } from '../lib/icons'
import { whenLabel } from '../lib/insights'
import { kindOf, lastMethod, payIcon, rememberMethod, visibleMethods } from '../lib/payments'
import { newId } from '../lib/offline'
import { sounds } from '../lib/sound'
import { useSubmitLock } from '../lib/useSubmitLock'
import { checkDate, checkTitle } from '../lib/validate'
import { PrimaryBtn, RoundBtn, Screen, Segmented, TopBar } from '../ui/kit'

const DATE_COL = { expenses: 'spent_on', incomes: 'received_on', loans: 'due_on' }

/** Big amount: bold rupees, light decimals, blinking caret. A real (invisible) input takes the typing. */
function AmountEntry({ value, onChange, autoFocus }) {
  const input = useRef(null)
  const [focus, setFocus] = useState(false)
  const shown = formatAmount(value)
  const [whole, frac] = shown.split('.')
  const len = shown.length
  return (
    <label className={`amount-entry ${focus ? 'focus' : ''}`} htmlFor="amount">
      <span className="amount-label">Enter amount</span>
      <span className={`amount-show ${len > 11 ? 'xs' : len > 8 ? 'sm' : ''}`} aria-hidden="true">
        <span className="amount-cur">{getCurrency()}</span>
        <span className={`amount-whole ${whole ? '' : 'ghost'}`}>{whole || '0'}</span>
        <span className="amount-frac">{frac !== undefined ? `.${frac}` : <span className="ghost">.00</span>}</span>
        {focus && <span className="amount-caret" />}
      </span>
      <input
        ref={input}
        id="amount"
        aria-label="Amount"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="next"
        className="amount-input"
        value={shown}
        autoFocus={autoFocus}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onChange={(e) => {
          onChange(cleanAmount(e.target.value))
          // always type at the end (the caret is drawn there)
          requestAnimationFrame(() => {
            const el = input.current
            if (el && document.activeElement === el) el.setSelectionRange(el.value.length, el.value.length)
          })
        }}
      />
    </label>
  )
}

export default function AddTx() {
  const data = useData()
  const { categories, incomeCategories, expenses, incomes, loans, month, save, features } = data
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const prefill = location.state?.prefill || null

  // Editing? ?edit=expenses:<id>
  const [editType, editId] = (params.get('edit') || '').split(':')
  const row = editType ? (data[editType] || []).find((r) => r.id === editId) : null
  const [type, setType] = useState(row ? editType : params.get('type') || prefill?.type || 'expenses')
  const kind = kindOf(type)

  const [amount, setAmount] = useState(row ? cleanAmount(String(row.amount)) : prefill?.amount ? cleanAmount(String(prefill.amount)) : '')
  const [title, setTitle] = useState(row?.title ?? prefill?.title ?? '')
  const [note, setNote] = useState(row?.note ?? prefill?.note ?? '')
  const [date, setDate] = useState(row?.[DATE_COL[editType]] ?? prefill?.date ?? defaultDateFor(month))
  const [status, setStatus] = useState(row?.status ?? 'pending')
  const [method, setMethod] = useState(row ? row.payment_method || '' : prefill?.method || lastMethod(kind) || '')
  const [pick, setPick] = useState(row?.category_id ? { id: row.category_id } : null) // { id } | { suggested }
  const [userPicked, setUserPicked] = useState(!!row)
  const [menu, setMenu] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useSubmitLock() // one tap = one save
  // This entry's id, fixed when the screen opens: however many times it is sent (double tap, retry,
  // flaky network, offline sync), it can only ever be one transaction.
  const [draftId] = useState(newId)
  const [error, setError] = useState('')

  // Switching Expense ↔ Income swaps the payment methods (and their last-used one)
  const methods = useMemo(() => {
    const list = visibleMethods(kind)
    if (method && !list.some((m) => m.name === method)) list.push({ id: 'cur', name: method, icon: 'wallet' })
    return list
  }, [kind, method])
  const changeType = (t) => {
    setType(t)
    const k = kindOf(t)
    if (!row) setMethod(lastMethod(k) || '')
    // expense and income categories are separate lists: start fresh
    if (!row) {
      setPick(null)
      setUserPicked(false)
    }
    setError('')
  }

  // Categories: expenses always; income ones once the database has them (optional for income)
  const catKind = type === 'incomes' ? 'income' : 'expense'
  const showCats = type === 'expenses' || (type === 'incomes' && !!features?.incomeCategories)
  const pool = catKind === 'income' ? incomeCategories : categories
  const layout = useCatLayout()

  // Hisaab AI: guess the category from what was typed (title / shop). Only until the person picks one.
  const guess = useMemo(() => {
    if (type === 'expenses') return matchCategory(guessCategoryName(`${title} ${note}`) || prefill?.categoryHint || null, categories)
    if (showCats) return matchCategory(guessIncomeName(`${title} ${note}`), incomeCategories, SUGGESTED_INCOME_CATEGORIES)
    return null
  }, [type, title, note, categories, incomeCategories, showCats, prefill])
  useEffect(() => {
    if (!userPicked && guess) setPick(guess.id ? { id: guess.id } : { suggested: guess.suggested })
  }, [guess, userPicked])

  // the person's order, without the ones they hid (a hidden one still shows if this entry uses it)
  const isPicked = (t) => (t.id ? pick?.id === t.id : pick?.suggested?.name === t.name)
  const tiles = useMemo(
    () => layoutList(catKind, pool, layout).filter((t) => !t.hidden || (t.id ? pick?.id === t.id : pick?.suggested?.name === t.name)),
    [catKind, pool, layout, pick],
  )
  // an expense needs a category: start with the first one shown
  useEffect(() => {
    if (type === 'expenses' && !pick && !userPicked && !guess && tiles[0]) setPick(tiles[0].id ? { id: tiles[0].id } : { suggested: tiles[0].suggested })
  }, [type, pick, userPicked, guess, tiles])

  const suggestions = useMemo(() => {
    const src = type === 'expenses' ? expenses : type === 'incomes' ? incomes : loans
    const counts = new Map()
    for (const r of src) {
      const k = r.title.trim()
      const cur = counts.get(k.toLowerCase()) || { title: k, n: 0, category_id: r.category_id }
      cur.n++
      counts.set(k.toLowerCase(), cur)
    }
    const all = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 10)
    return title ? all.filter((s) => s.title.toLowerCase().includes(title.toLowerCase()) && s.title.toLowerCase() !== title.toLowerCase()) : all
  }, [type, expenses, incomes, loans, title])

  const submit = async (e) => {
    e?.preventDefault()
    const n = parseAmount(amount)
    if (!(n > 0)) return setError('Enter an amount greater than 0')
    if (n > MAX_AMOUNT) return setError('That amount is too large')
    if (type === 'expenses' && !pick) return setError('Pick a category')
    const finalTitle = (title.trim() || (type === 'incomes' ? 'Income' : type === 'loans' ? 'Loan payment' : pick?.suggested?.name || categories.find((c) => c.id === pick?.id)?.name || 'Expense')).slice(0, 120)
    const titleErr = checkTitle(finalTitle)
    if (titleErr) return setError(titleErr)
    const dateErr = checkDate(date)
    if (dateErr) return setError(dateErr)
    if (note.length > 200) return setError('Keep the note under 200 characters')
    if (!lock.take()) return
    setError('')
    setBusy(true)
    try {
      let categoryId = pick?.id
      let categoryName = categories.find((c) => c.id === categoryId)?.name
      if (showCats && pick?.suggested) {
        // a suggested category is created the first time it's used
        const s = pick.suggested
        const created = await save('categories', { name: s.name, icon: s.icon, color: s.color, budget: null, sort_order: pool.length, kind: catKind })
        categoryId = created.id
        categoryName = created.name
      }
      const base = { title: finalTitle, amount: n, [DATE_COL[type]]: date, payment_method: method || null, note: note.trim() || null }
      if (row) base.id = row.id
      if (type === 'expenses') base.category_id = categoryId
      if (type === 'incomes' && showCats) base.category_id = categoryId || null
      if (type === 'loans') base.status = status
      const saved = await save(type, base, { id: draftId })
      rememberMethod(kind, method)
      if (row) {
        sounds.success()
        toast.success(`Updated ${finalTitle}`, { description: money(n) })
        navigate(-1)
      } else if (type === 'loans') {
        sounds.success()
        toast.success(`Added ${finalTitle}`, { description: `${money(n)} · ${status}` })
        navigate('/loans', { replace: true })
      } else {
        navigate('/added', { replace: true, state: { type, id: saved.id, amount: n, title: finalTitle, categoryId, categoryName, date, method, when: whenLabel({ ...saved, [DATE_COL[type]]: date }) } })
      }
    } catch (err) {
      lock.release()
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const heading = row ? `Edit ${type === 'incomes' ? 'income' : type === 'loans' ? 'loan' : 'expense'}` : type === 'loans' ? 'Add Loan Payment' : 'Add Transaction'

  return (
    <Screen variant="soft" className="pg-narrow add-screen" banners={false}>
      <TopBar
        left={<RoundBtn icon={X} label="Close" onClick={() => navigate(-1)} />}
        title={heading}
        right={
          !row && (
            <div className="dropdown">
              <RoundBtn icon={MoreHorizontal} label="More" onClick={() => setMenu((m) => !m)} aria-expanded={menu} />
              <AnimatePresence>
                {menu && (
                  <motion.div className="dropdown-menu" initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>
                    <button type="button" onClick={() => (setMenu(false), changeType(type === 'loans' ? 'expenses' : 'loans'))}>
                      <HandCoins size={16} /> {type === 'loans' ? 'Add income / expense' : 'Add a loan payment'}
                      <Tick />
                    </button>
                    <button type="button" onClick={() => navigate('/scan')}>
                      <ScanLine size={16} /> Scan a receipt
                      <Tick />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        }
      />

      <form className="add-form" onSubmit={submit}>
        {!row && type !== 'loans' && (
          <Segmented
            id="addtype"
            value={type}
            onChange={changeType}
            options={[
              { value: 'expenses', label: 'Expense' },
              { value: 'incomes', label: 'Income' },
            ]}
          />
        )}

        <AmountEntry value={amount} onChange={setAmount} autoFocus={!row && !prefill} />

        <AnimatePresence>
          {showCats && guess && !userPicked && (
            <motion.p className="ai-detect" initial={{ opacity: 0, y: -4, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>
              <Sparkles size={15} /> Hisaab AI detected: {guess.name}
            </motion.p>
          )}
        </AnimatePresence>

        <div className="field">
          <label htmlFor="entry-title">What was it?</label>
          <input id="entry-title" className="input" placeholder={type === 'expenses' ? 'e.g. Groceries' : type === 'incomes' ? 'e.g. Salary' : 'e.g. Car instalment'} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          {suggestions.length > 0 && (
            <div className="chips chips-tight">
              {suggestions.map((s) => (
                <button
                  type="button"
                  key={s.title}
                  className="chip"
                  onClick={() => {
                    setTitle(s.title)
                    if (showCats && s.category_id) {
                      setPick({ id: s.category_id })
                      setUserPicked(true)
                    }
                  }}
                >
                  {s.title}
                  <Tick />
                </button>
              ))}
            </div>
          )}
        </div>

        {showCats && (
          <div className="field">
            <label>{type === 'incomes' ? 'Category (optional)' : 'Category'}</label>
            <div className="cat-grid">
              {tiles.map((t) => (
                <motion.button
                  key={t.key}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  className={`cat-tile ${isPicked(t) ? 'on' : ''} ${t.suggested ? 'suggested' : ''}`}
                  aria-pressed={isPicked(t)}
                  onClick={() => {
                    // income: tap the picked one again to leave it uncategorised
                    if (type === 'incomes' && isPicked(t)) setPick(null)
                    else setPick(t.id ? { id: t.id } : { suggested: t.suggested })
                    setUserPicked(true)
                  }}
                >
                  <span className="cat-tile-icon">{createElement(iconFor(t.icon), { size: 19, strokeWidth: 1.9 })}</span>
                  <span className="cat-tile-name">{t.name}</span>
                  <Tick />
                </motion.button>
              ))}
              <button type="button" className="cat-tile" onClick={() => navigate(`/profile/categories${type === 'incomes' ? '?kind=income' : ''}`)}>
                <span className="cat-tile-icon">
                  <MoreHorizontal size={19} />
                </span>
                <span className="cat-tile-name">More</span>
                <Tick />
              </button>
            </div>
          </div>
        )}

        {type === 'loans' && (
          <div className="field">
            <label>Status</label>
            <div className="seg-chips">
              {[
                ['pending', 'Pending', Clock],
                ['paid', 'Paid', CheckCircle2],
              ].map(([v, l, Icon]) => (
                <button key={v} type="button" className={`chip ${status === v ? 'on' : ''}`} onClick={() => setStatus(v)} aria-pressed={status === v}>
                  <Icon size={15} /> {l}
                  <Tick />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="form-rows">
          <label className="form-row">
            <Calendar size={19} />
            <span className="grow">{date === todayISO() ? `Today, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : new Date(date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <ChevronRight size={18} className="muted" />
            <input type="date" className="row-date" aria-label="Date" min="2000-01-01" max={todayISO()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>

          {features.paymentMethods && (
            <div className="form-row pay-row">
              <span className="pay-label">{type === 'incomes' ? 'Received by' : 'Paid with'}</span>
              <div className="pay-chips" role="radiogroup" aria-label="Payment method">
                {methods.map((m) => (
                  <button key={m.id + m.name} type="button" role="radio" aria-checked={method === m.name} className={`pay-chip ${method === m.name ? 'on' : ''}`} onClick={() => setMethod(method === m.name ? '' : m.name)}>
                    {createElement(payIcon(m.icon), { size: 16 })} {m.name}
                    <Tick />
                  </button>
                ))}
              </div>
            </div>
          )}

          {features.paymentMethods && (
            <label className="form-row">
              <StickyNote size={19} />
              <input className="row-input" placeholder={type === 'incomes' ? 'From (e.g. company, client)' : 'Shop or note (e.g. Imtiaz Super)'} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
            </label>
          )}
        </div>

        {date.slice(0, 7) !== month && !row && <p className="hint">This will be saved in {monthLabel(date.slice(0, 7))}.</p>}

        <AnimatePresence>
          {error && (
            <motion.p className="form-error" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0, x: [0, -6, 6, -4, 4, 0] }} exit={{ opacity: 0 }}>
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <div className="sticky-save">
          <PrimaryBtn type="submit" disabled={busy}>
            {busy ? <Loader2 className="spin" size={20} /> : row ? 'Save changes' : type === 'loans' ? 'Save loan payment' : 'Save Transaction'}
          </PrimaryBtn>
        </div>
      </form>
    </Screen>
  )
}
