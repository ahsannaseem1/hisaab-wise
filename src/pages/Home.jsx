import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, Bell, ChevronDown, Eye, EyeOff, HandCoins, Inbox, PieChart, ScanLine, Target, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import Tick from '../components/Tick'
import TxRow, { SwipeGroup } from '../components/TxRow'
import useSwipe from '../components/useSwipe'
import { useData } from '../context/DataContext'
import { monthLabel, money, monthKey, shiftMonth } from '../lib/format'
import { summarize } from '../lib/stats'
import { delta, spendingPeriod, transactions } from '../lib/insights'
import { buildNotifications, unreadCount, useReadIds } from '../lib/notify'
import { haptic } from '../lib/haptics'
import { sounds } from '../lib/sound'
import { writePref } from '../lib/storage'
import useUserName from '../lib/useUserName'
import { InkCard } from '../ui/InkCard'
import Money, { HIDE_KEY, useHidden } from '../ui/Money'
import { Empty, MonthPill, RoundBtn, Screen, TopBar, rise } from '../ui/kit'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function SpendingCard({ expenses }) {
  const [period, setPeriod] = useState('week')
  const [menu, setMenu] = useState(false)
  const s = useMemo(() => spendingPeriod(expenses, period), [expenses, period])
  const d = delta(s.total, s.prev)
  const max = Math.max(...s.bars.map((b) => b.value), 1)
  return (
    <motion.section className="card spend-card" {...rise(2)}>
      <div className="card-head">
        <h2>Spending</h2>
        <div className="dropdown">
          <button type="button" className="pill-select" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
            {period === 'week' ? 'This Week' : 'This Month'} <ChevronDown size={15} />
            <Tick />
          </button>
          <AnimatePresence>
            {menu && (
              <motion.div className="dropdown-menu" initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.96 }}>
                {[
                  ['week', 'This Week'],
                  ['month', 'This Month'],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    className={period === v ? 'on' : ''}
                    onClick={() => {
                      setPeriod(v)
                      setMenu(false)
                    }}
                  >
                    {l}
                    <Tick />
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="spend-body">
        <div className="spend-left">
          <Money value={s.total} count className="money-lg" />
          {d !== null ? (
            <span className={`delta-pill ${d <= 0 ? 'good' : 'bad'}`}>
              {d <= 0 ? <TrendingDown size={15} /> : <TrendingUp size={15} />}
              {Math.abs(Math.round(d * 100))}% {d <= 0 ? 'less' : 'more'} than {s.prevLabel}
            </span>
          ) : (
            <span className="delta-pill neutral">Nothing to compare yet</span>
          )}
        </div>
        <div className="mini-bars" aria-label={`Spending by ${period === 'week' ? 'day' : 'week'}`}>
          {s.bars.map((b, i) => (
            <div key={i} className={`mini-bar ${b.current ? 'current' : ''} ${b.future ? 'future' : ''}`} title={`${b.label}: ${money(b.value)}`}>
              <motion.span initial={{ height: 0 }} animate={{ height: `${Math.max(8, (b.value / max) * 100)}%` }} transition={{ delay: 0.15 + i * 0.04, type: 'spring', stiffness: 200, damping: 22 }} />
              <small>{b.label}</small>
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  )
}

// Month change = a deck of cards: the current month flies off the way you swiped, and the next
// month's card rises from the stack underneath. Only transform + opacity move (smooth on phones), and
// the leaving card drops its glass blur while it moves (blur is what makes animations stutter).
const STACK = {
  enter: { scale: 0.92, y: 14, opacity: 0.6, zIndex: 1 },
  center: { scale: 1, y: 0, x: 0, rotate: 0, opacity: 1, zIndex: 1, transition: { type: 'spring', stiffness: 300, damping: 30, mass: 0.9 } },
  // dir 1 = to a later month (swipe left): the card leaves to the left
  exit: (dir) => ({ x: dir >= 0 ? '-115%' : '115%', y: -8, rotate: dir >= 0 ? -6 : 6, opacity: 0, zIndex: 3, transition: { duration: 0.42, ease: [0.32, 0.72, 0, 1] } }),
}

export default function Home() {
  const data = useData()
  const { summary, month, monthDir, setMonth, categories, expenses, loans, busy, deductLoans } = data
  const navigate = useNavigate()
  const name = useUserName()
  const hidden = useHidden()
  const read = useReadIds()
  const unread = useMemo(() => unreadCount(buildNotifications(data), read), [data, read])
  // The card has its own month, which switches instantly; the rest of the page follows as a background
  // (interruptible) update – so the card animation never waits for the whole screen to re-render.
  const [view, setView] = useState(month)
  const [viewDir, setViewDir] = useState(monthDir)
  useEffect(() => {
    // month changed somewhere else (another page): follow it
    setView((v) => (v === month ? v : month))
    setViewDir(monthDir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month])
  const isCurrentMonth = view >= monthKey()
  const [moving, setMoving] = useState(false) // while the cards move: no glass blur (smoother)
  const step = (d) => {
    if (d > 0 && isCurrentMonth) return
    const next = shiftMonth(view, d)
    setViewDir(d)
    setView(next)
    setMoving(true) // same render as the switch: no glass blur from the very first frame
    startTransition(() => setMonth(next))
  }
  const card = useMemo(() => (view === month ? summary : summarize({ month: view, ...data, categories, deductLoans })), [view, month, summary, data, categories, deductLoans])
  // after the first month change, the card's own entrance animation is replaced by the deck animation
  const changed = useRef(false)
  const shownMonth = useRef(view)
  if (view !== shownMonth.current) {
    changed.current = true
    shownMonth.current = view
  }
  const balance = busy ? 0 : card.balance
  // whoosh (if sounds are on) + a light haptic tick as the card leaves
  useEffect(() => {
    if (!changed.current) return
    sounds.month(viewDir)
    haptic(8)
    setMoving(true)
    const t = setTimeout(() => setMoving(false), 480)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view])
  const swipe = useSwipe({ onLeft: () => step(1), onRight: () => step(-1) })
  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories])

  const recent = useMemo(() => transactions({ expenses: summary.expenses, incomes: summary.incomes }).slice(0, 6), [summary.expenses, summary.incomes])
  const bills = loans.filter((l) => l.status === 'pending').slice(0, 2).map((l) => ({ ...l, _type: 'loans' }))

  const toggleHidden = () => {
    writePref(HIDE_KEY, !hidden)
    window.dispatchEvent(new Event('hw:hide-amounts'))
  }

  return (
    <Screen variant="sky" className="pg-home">
      <TopBar
        left={<Logo size={34} className="logo-on-sky" />}
        right={
          <>
            <RoundBtn icon={ScanLine} label="Scan receipt" onClick={() => navigate('/scan')} className="glass" />
            <RoundBtn icon={Bell} label={unread ? `Notifications, ${unread} unread` : 'Notifications'} badge={unread} onClick={() => navigate('/notifications')} className="glass" />
          </>
        }
      />
      <div className="hello-row">
        <p className="hello">
          {greeting()}, <strong>{name.split(' ')[0]}</strong>
        </p>
        <MonthPill label={monthLabel(view, 'short')} onPrev={() => step(-1)} onNext={() => step(1)} nextDisabled={isCurrentMonth} />
      </div>

      <div className="home-grid">
      <div className="home-main">
      <div {...swipe} className={`ink-swipe ${moving ? 'is-moving' : ''}`}>
        <span className="ink-deck" aria-hidden="true" />
        <AnimatePresence mode="popLayout" initial={false} custom={viewDir}>
        <motion.div key={view} className="ink-stack-card" custom={viewDir} variants={STACK} initial="enter" animate="center" exit="exit">
        <InkCard
          count={!changed.current}
          initial={changed.current ? false : undefined}
          icon={Wallet}
          label={isCurrentMonth ? 'Available Balance' : `Balance · ${monthLabel(view)}`}
          value={balance}
          pill={card.income ? `${money(card.income)} income ${view === monthKey() ? 'this month' : `in ${monthLabel(view, 'name')}`}` : 'No income added yet'}
          pillTone={card.income ? 'pos' : 'muted'}
          tiles={[
            { icon: ArrowDownLeft, label: 'Income', value: card.income, tone: 'income', onClick: () => navigate('/transactions?type=incomes') },
            { icon: ArrowUpRight, label: 'Expenses', value: card.spent, tone: 'expense', onClick: () => navigate('/transactions?type=expenses') },
          ]}
        >
          <button type="button" className="eye-btn" onClick={toggleHidden} aria-label={hidden ? 'Show amounts' : 'Hide amounts'}>
            {hidden ? <EyeOff size={22} /> : <Eye size={22} />}
            <Tick />
          </button>
        </InkCard>
        </motion.div>
        </AnimatePresence>
      </div>

      <motion.nav className="quick" aria-label="Shortcuts" {...rise(1)}>
        {[
          ['Budgets', PieChart, '/budgets'],
          ['Goals', Target, '/goals'],
          ['Loans', HandCoins, '/loans'],
          ['Scan', ScanLine, '/scan'],
        ].map(([label, Icon, to]) => (
          <button key={to} type="button" className="quick-btn" onClick={() => navigate(to)}>
            <span className="quick-icon">
              <Icon size={20} strokeWidth={1.8} />
            </span>
            <small>{label}</small>
            <Tick />
          </button>
        ))}
      </motion.nav>

      <SpendingCard expenses={expenses} />
      </div>

      <motion.section className="card home-tx" {...rise(3)}>
        <div className="card-head">
          <h2>Transactions</h2>
          <button type="button" className="link-btn" onClick={() => navigate('/transactions')}>
            See all <ArrowUpRight size={15} />
            <Tick />
          </button>
        </div>
        {busy ? (
          <div className="rows-skeleton">
            {[0, 1, 2].map((i) => (
              <span key={i} className="bone row-bone" />
            ))}
          </div>
        ) : recent.length || bills.length ? (
          <SwipeGroup>
            <ul className="tx-list">
              <AnimatePresence initial={false}>
                {bills.map((l, i) => (
                  <TxRow key={`loans-${l.id}`} index={i} row={l} sub={`${l.payment_method || 'Loan'} · ${l.due_on < new Date().toISOString().slice(0, 10) ? 'Overdue' : 'Due now'}`} />
                ))}
                {recent.map((r, i) => (
                  <TxRow key={`${r._type}-${r.id}`} index={i + bills.length} row={r} cat={catById[r.category_id]} />
                ))}
              </AnimatePresence>
            </ul>
          </SwipeGroup>
        ) : (
          <Empty icon={Inbox} title={`Nothing in ${monthLabel(month)} yet`} text="Tap + to add your first income or expense." />
        )}
      </motion.section>
      </div>
    </Screen>
  )
}
