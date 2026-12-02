import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, HandCoins, Inbox, Search, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import AnimatedNumber from '../components/AnimatedNumber'
import CategoryIcon from '../components/CategoryIcon'
import { useEntrySheet } from '../components/EntrySheet'
import Greeting from '../components/Greeting'
import MonthSwitcher from '../components/MonthSwitcher'
import useSwipe from '../components/useSwipe'
import { haptic } from '../lib/haptics'
import ProgressBar from '../components/ProgressBar'
import { OverviewSkeleton } from '../components/Skeletons'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { dayLabel, money, monthLabel } from '../lib/format'
import { seriesColor } from '../lib/palette'
import { budgetState } from '../lib/stats'

const stagger = { show: { transition: { staggerChildren: 0.05 } } }
const item = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 26 } } }

export default function Overview() {
  const { categories, summary, month, monthDir, stepMonth, deductLoans, loading, busy } = useData()
  const swipe = useSwipe({ onLeft: () => (haptic(), stepMonth(1)), onRight: () => (haptic(), stepMonth(-1)) })
  const { theme } = useTheme()
  const { open } = useEntrySheet()
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')

  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories])
  const spentPct = summary.income ? Math.min(1, (summary.spent + (deductLoans ? summary.loansPaid : 0)) / summary.income) : 0

  const alerts = categories
    .filter((c) => c.budget)
    .map((c) => ({ c, ...budgetState(summary.byCategory[c.id] || 0, c.budget), spent: summary.byCategory[c.id] || 0 }))
    .filter((a) => a.level === 'over' || a.level === 'near')

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    let rows
    if (tab === 'income') rows = summary.incomes.map((r) => ({ ...r, _type: 'incomes', _date: r.received_on }))
    else rows = summary.expenses.filter((e) => tab === 'all' || e.category_id === tab).map((r) => ({ ...r, _type: 'expenses', _date: r.spent_on }))
    if (q) rows = rows.filter((r) => r.title.toLowerCase().includes(q))
    return rows
  }, [tab, query, summary])

  const listTotal = list.reduce((s, r) => s + r.amount, 0)

  if (busy)
    return (
      <div className="page">
        <Greeting />
        <div className="page-head">
          <MonthSwitcher />
        </div>
        <OverviewSkeleton />
      </div>
    )

  return (
    <div className="page">
      <Greeting />
      <div className="page-head">
        <MonthSwitcher />
      </div>

      <motion.section key={`hero-${month}`} className="hero" {...swipe} initial={{ opacity: 0, x: monthDir * 48 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
        <div className="hero-glow" aria-hidden />
        <p className="hero-label">Closing balance · {monthLabel(month, 'name')}</p>
        <h1 className="hero-value">
          <AnimatedNumber value={summary.balance} />
        </h1>
        <div className="hero-bar">
          <motion.div className="hero-bar-fill" initial={{ width: 0 }} animate={{ width: `${spentPct * 100}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
        </div>
        <p className="hero-sub">{summary.income ? `${Math.round(spentPct * 100)}% of income used` : 'Add your salary to see your balance'}</p>
        <div className="hero-stats">
          <button className="hero-stat" onClick={() => open('incomes')}>
            <span className="hero-stat-icon in">
              <ArrowDownLeft size={16} />
            </span>
            <span>
              <small>Income</small>
              <strong>
                <AnimatedNumber value={summary.income} />
              </strong>
            </span>
          </button>
          <div className="hero-stat">
            <span className="hero-stat-icon out">
              <ArrowUpRight size={16} />
            </span>
            <span>
              <small>Spent</small>
              <strong>
                <AnimatedNumber value={summary.spent} />
              </strong>
            </span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-icon loan">
              <HandCoins size={16} />
            </span>
            <span>
              <small>Loans paid{deductLoans ? '' : ' (not deducted)'}</small>
              <strong>
                <AnimatedNumber value={summary.loansPaid} />
              </strong>
            </span>
          </div>
        </div>
      </motion.section>

      <AnimatePresence>
        {alerts.length > 0 && (
          <motion.div className="alerts" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            {alerts.map((a) => (
              <div key={a.c.id} className={`alert ${a.level}`}>
                <AlertTriangle size={18} />
                <span>
                  <strong>{a.c.name}</strong> {a.level === 'over' ? `is over budget by ${money(a.spent - a.c.budget)}` : `has used ${Math.round(a.pct * 100)}% of its budget`}
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.section className="cat-grid" variants={stagger} initial="hidden" animate="show" key={month}>
        {categories.map((c) => {
          const spent = summary.byCategory[c.id] || 0
          const b = budgetState(spent, c.budget)
          const count = summary.expenses.filter((e) => e.category_id === c.id).length
          const active = tab === c.id
          return (
            <motion.button
              variants={item}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.97 }}
              key={c.id}
              className={`card cat-card ${active ? 'active' : ''}`}
              style={{ '--c': seriesColor(c.color, theme) }}
              onClick={() => setTab(active ? 'all' : c.id)}
            >
              <div className="cat-card-top">
                <CategoryIcon icon={c.icon} color={c.color} size={38} />
                <span className="muted tiny">{count} item{count === 1 ? '' : 's'}</span>
              </div>
              <span className="cat-card-name">{c.name}</span>
              <strong className="cat-card-value">
                <AnimatedNumber value={spent} />
              </strong>
              {c.budget ? (
                <>
                  <ProgressBar value={b.pct} color={seriesColor(c.color, theme)} level={b.level} />
                  <span className="muted tiny">of {money(c.budget)}</span>
                </>
              ) : (
                <span className="muted tiny">{summary.spent ? `${Math.round((spent / summary.spent) * 100)}% of spending` : 'No spending yet'}</span>
              )}
            </motion.button>
          )
        })}
      </motion.section>

      <section className="card list-card">
        <div className="list-head">
          <div className="tabs-scroll">
            {[{ id: 'all', name: 'All' }, ...categories, { id: 'income', name: 'Income' }].map((t) => (
              <button key={t.id} className={`tab-pill ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
                {tab === t.id && <motion.span layoutId="list-tab" className="tab-pill-bg" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={16} />
            <input placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search entries" />
          </label>
        </div>

        <div className="list-summary">
          <span className="muted">
            {list.length} entr{list.length === 1 ? 'y' : 'ies'}
          </span>
          <strong className="tabular">{money(listTotal)}</strong>
        </div>

        {loading ? (
          <div className="skeleton-list">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <motion.div className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Inbox size={40} />
            <p>Nothing here yet</p>
            <button className="btn btn-ghost" onClick={() => open(tab === 'income' ? 'incomes' : 'expenses', null, { categoryId: catById[tab] ? tab : undefined })}>
              Add {tab === 'income' ? 'income' : 'an expense'}
            </button>
          </motion.div>
        ) : (
          <motion.ul className="entries" layout>
            <AnimatePresence initial={false}>
              {list.map((r, i) => {
                const cat = catById[r.category_id]
                return (
                  <motion.li
                    key={r.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i * 0.025, 0.4) } }}
                    exit={{ opacity: 0, x: 40, height: 0 }}
                  >
                    <button className="entry" onClick={() => open(r._type, r)}>
                      {r._type === 'incomes' ? <CategoryIcon Icon={TrendingUp} color="#008300" size={40} /> : <CategoryIcon icon={cat?.icon} color={cat?.color} size={40} />}
                      <span className="entry-main">
                        <span className="entry-title">{r.title}</span>
                        <span className="muted tiny">
                          {r._type === 'incomes' ? 'Income' : cat?.name} · {dayLabel(r._date)}
                        </span>
                      </span>
                      <span className={`entry-amount tabular ${r._type === 'incomes' ? 'pos' : ''}`}>
                        {r._type === 'incomes' ? '+' : '−'}
                        {money(r.amount)}
                      </span>
                    </button>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </motion.ul>
        )}
      </section>
    </div>
  )
}
