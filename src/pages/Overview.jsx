import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ChevronRight, CloudOff, Inbox, Search, TrendingUp, X } from 'lucide-react'
import { memo, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BalanceCard from '../components/BalanceCard'
import CategoryIcon from '../components/CategoryIcon'
import { useEntrySheet } from '../components/EntrySheet'
import Greeting from '../components/Greeting'
import MonthSwitcher from '../components/MonthSwitcher'
import { OverviewSkeleton } from '../components/Skeletons'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { money, todayISO } from '../lib/format'
import { seriesColor } from '../lib/palette'
import { budgetState } from '../lib/stats'
import Tick from '../components/Tick'

const PAGE = 40 // rows rendered at a time – keeps long months fast

/** One transaction. Memoised: adding an entry re-draws only the new row, not all of them. */
const Row = memo(function Row({ r, cat, i, onOpen }) {
  return (
    <li className={i < 14 ? 'row-in' : ''} style={i < 14 ? { '--i': i } : undefined}>
      <button className="cell" onClick={() => onOpen(r._type, r)}>
        {r._type === 'incomes' ? <CategoryIcon Icon={TrendingUp} color="#008300" size={38} /> : <CategoryIcon icon={cat?.icon} color={cat?.color} size={38} />}
        <span className="cell-main">
          <span className="cell-title">{r.title}</span>
          <span className="cell-sub">
            {r._type === 'incomes' ? 'Income' : cat?.name}
            {r._pending && (
              <span className="pending-tag">
                <CloudOff size={11} /> Not synced
              </span>
            )}
          </span>
        </span>
        <span className={`cell-amount tabular ${r._type === 'incomes' ? 'pos' : ''}`}>
          {r._type === 'incomes' ? '+' : '−'}
          {money(r.amount)}
        </span>
        <Tick />
      </button>
    </li>
  )
},
// rows are rebuilt as new objects on every update, so compare what's actually shown
(a, b) => a.r.id === b.r.id && a.r.amount === b.r.amount && a.r.title === b.r.title && a.r._type === b.r._type && a.r._pending === b.r._pending && a.cat === b.cat && a.i === b.i && a.onOpen === b.onOpen)

function dayHeading(iso) {
  const today = todayISO()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const yesterday = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
  if (iso === today) return 'Today'
  if (iso === yesterday) return 'Yesterday'
  const [yy, mm, dd] = iso.split('-').map(Number)
  return new Date(yy, mm - 1, dd).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })
}

export default function Overview() {
  const { categories, summary, busy } = useData()
  const { theme } = useTheme()
  const { open } = useEntrySheet()
  const navigate = useNavigate()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [limit, setLimit] = useState(PAGE)

  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories])

  const alerts = categories
    .filter((c) => c.budget)
    .map((c) => ({ c, ...budgetState(summary.byCategory[c.id] || 0, c.budget), spent: summary.byCategory[c.id] || 0 }))
    .filter((a) => a.level === 'over' || a.level === 'near')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const inc = summary.incomes.map((r) => ({ ...r, _type: 'incomes', _date: r.received_on }))
    const ex = summary.expenses.map((r) => ({ ...r, _type: 'expenses', _date: r.spent_on }))
    let list = filter === 'income' ? inc : filter === 'all' ? [...ex, ...inc] : ex.filter((e) => e.category_id === filter)
    if (q) list = list.filter((r) => r.title.toLowerCase().includes(q))
    return list.sort((a, b) => b._date.localeCompare(a._date) || (b.created_at || '').localeCompare(a.created_at || ''))
  }, [filter, query, summary])

  const groups = useMemo(() => {
    const out = []
    for (const r of rows.slice(0, limit)) {
      const last = out[out.length - 1]
      if (last && last.date === r._date) last.rows.push(r)
      else out.push({ date: r._date, rows: [r] })
    }
    return out
  }, [rows, limit])

  const setFilterReset = (f) => {
    setFilter(f)
    setLimit(PAGE)
  }

  if (busy)
    return (
      <div className="page">
        <Greeting />
        <MonthSwitcher />
        <OverviewSkeleton />
      </div>
    )

  let rowIndex = 0
  return (
    <div className="page ov">
      <Greeting />
      <MonthSwitcher />
      <BalanceCard />

      <AnimatePresence>
        {alerts.length > 0 && (
          <motion.div className="ov-alerts rise" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            {alerts.map((a) => (
              <div key={a.c.id} className={`ov-alert ${a.level}`}>
                <AlertTriangle size={16} />
                <span>
                  <strong>{a.c.name}</strong> {a.level === 'over' ? `is over budget by ${money(a.spent - a.c.budget)}` : `has used ${Math.round(a.pct * 100)}% of its budget`}
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <section className="ov-section rise" style={{ '--d': 1 }}>
        <div className="section-title">
          <h2>Categories</h2>
          <button type="button" role="link" className="section-link" onClick={() => navigate('/settings')}>
            Manage <ChevronRight size={15} />
            <Tick />
          </button>
        </div>
        <div className="carousel">
          {categories.map((c) => {
            const spent = summary.byCategory[c.id] || 0
            const b = budgetState(spent, c.budget)
            const color = seriesColor(c.color, theme)
            const active = filter === c.id
            return (
              <button key={c.id} className={`ccard ${active ? 'active' : ''}`} style={{ '--c': color }} onClick={() => setFilterReset(active ? 'all' : c.id)} aria-pressed={active}>
                <CategoryIcon icon={c.icon} color={c.color} size={34} />
                <span className="ccard-name">{c.name}</span>
                <strong className="ccard-value">{money(spent)}</strong>
                {c.budget ? (
                  <span className={`ccard-track ${b.level}`}>
                    <span style={{ transform: `scaleX(${Math.min(1, b.pct)})` }} />
                  </span>
                ) : (
                  <small className="muted">{summary.spent ? `${Math.round((spent / summary.spent) * 100)}% of spending` : 'No spending'}</small>
                )}
                <Tick />
              </button>
            )
          })}
        </div>
      </section>

      <section className="ov-section rise" style={{ '--d': 2 }}>
        <div className="section-title">
          <h2>Transactions</h2>
          <button className={`icon-btn small ${searching ? 'on' : ''}`} onClick={() => (setSearching((s) => !s), setQuery(''))} aria-label={searching ? 'Close search' : 'Search transactions'}>
            {searching ? <X size={17} /> : <Search size={17} />}
            <Tick />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {searching && (
            <motion.label className="search" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 42 }} exit={{ opacity: 0, height: 0 }}>
              <Search size={16} />
              <input autoFocus placeholder="Search transactions" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search entries" />
            </motion.label>
          )}
        </AnimatePresence>
        <div className="filters" role="tablist" aria-label="Filter transactions">
          {[{ id: 'all', name: 'All' }, { id: 'income', name: 'Income' }, ...categories].map((t) => (
            <button key={t.id} role="tab" aria-selected={filter === t.id} className={`filter ${filter === t.id ? 'active' : ''}`} onClick={() => setFilterReset(t.id)}>
              {filter === t.id && <motion.span layoutId="filter-pill" className="filter-pill" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
              <span>{t.name}</span>
              <Tick />
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <div className="empty rise">
            <Inbox size={38} />
            <p>{query ? 'No matches' : 'Nothing here yet'}</p>
            {!query && (
              <button className="btn btn-ghost" onClick={() => open(filter === 'income' ? 'incomes' : 'expenses', null, { categoryId: catById[filter] ? filter : undefined })}>
                {filter === 'income' ? 'Add income' : 'Add an expense'}
                <Tick />
              </button>
            )}
          </div>
        ) : (
          <>
            {groups.map((g) => (
              <div key={g.date} className="day">
                <div className="day-head">
                  <span>{dayHeading(g.date)}</span>
                  <span className="tabular">{money(g.rows.reduce((s, r) => s + (r._type === 'incomes' ? r.amount : -r.amount), 0))}</span>
                </div>
                <ul className="group">
                  {g.rows.map((r) => {
                    const i = rowIndex++
                    return <Row key={r.id} r={r} cat={catById[r.category_id]} i={i} onOpen={open} />
                  })}
                </ul>
              </div>
            ))}
            {rows.length > limit && (
              <button className="btn btn-ghost show-more" onClick={() => setLimit((l) => l + PAGE)}>
                Show more ({rows.length - limit} left)
                <Tick />
              </button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
