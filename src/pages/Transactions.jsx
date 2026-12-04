import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, CreditCard, Inbox, Search, TrendingUp, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Tick from '../components/Tick'
import TxRow, { SwipeGroup } from '../components/TxRow'
import useSwipe from '../components/useSwipe'
import { useData } from '../context/DataContext'
import { monthLabel, money } from '../lib/format'
import { dayHeading, sumAmt, transactions } from '../lib/insights'
import { allMethods } from '../lib/payments'
import { InkCard } from '../ui/InkCard'
import { BackBtn, Chips, Empty, MonthPill, RoundBtn, Screen, TopBar } from '../ui/kit'

const PAGE = 60

export default function Transactions() {
  const { summary, categories, incomeCategories = [], month, stepMonth, isCurrentMonth, busy } = useData()
  const [params, setParams] = useSearchParams()
  const filter = params.get('type') || 'all' // all | incomes | expenses | <categoryId>
  const pay = params.get('pay') || ''
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [payMenu, setPayMenu] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const setParam = (k, v) => {
    const next = new URLSearchParams(params)
    if (v && v !== 'all') next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
    setLimit(PAGE)
  }
  const swipe = useSwipe({ onLeft: () => !isCurrentMonth && stepMonth(1), onRight: () => stepMonth(-1) })
  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories])

  const methods = useMemo(() => {
    const names = new Set([...allMethods('expense'), ...allMethods('income')].map((m) => m.name))
    for (const r of [...summary.expenses, ...summary.incomes]) if (r.payment_method) names.add(r.payment_method)
    return [...names]
  }, [summary.expenses, summary.incomes])

  const rows = useMemo(() => {
    let list = transactions({ expenses: summary.expenses, incomes: summary.incomes })
    if (filter === 'incomes' || filter === 'expenses') list = list.filter((r) => r._type === filter)
    else if (filter !== 'all') list = list.filter((r) => r.category_id === filter)
    if (pay === '__none') list = list.filter((r) => !r.payment_method)
    else if (pay) list = list.filter((r) => r.payment_method === pay)
    const q = query.trim().toLowerCase()
    if (q) list = list.filter((r) => `${r.title} ${r.note || ''} ${r.payment_method || ''} ${catById[r.category_id]?.name || ''}`.toLowerCase().includes(q) || String(r.amount).includes(q))
    return list
  }, [summary.expenses, summary.incomes, filter, pay, query, catById])

  const groups = useMemo(() => {
    const map = new Map()
    for (const r of rows.slice(0, limit)) {
      if (!map.has(r._date)) map.set(r._date, [])
      map.get(r._date).push(r)
    }
    return [...map.entries()]
  }, [rows, limit])

  const net = summary.income - summary.spent
  const chips = [
    { value: 'all', label: 'All' },
    { value: 'incomes', label: 'Income' },
    { value: 'expenses', label: 'Expense' },
    ...categories.filter((c) => summary.byCategory[c.id]).map((c) => ({ value: c.id, label: c.name })),
    // income categories that have income this month (Salary, Freelance …)
    ...incomeCategories.filter((c) => summary.incomes.some((r) => r.category_id === c.id)).map((c) => ({ value: c.id, label: c.name })),
  ]

  return (
    <Screen variant="soft" className="pg-tx">
      <TopBar
        left={<BackBtn to="/" />}
        title="Transactions"
        right={<RoundBtn icon={searching ? X : Search} label={searching ? 'Close search' : 'Search'} onClick={() => (searching ? (setSearching(false), setQuery('')) : setSearching(true))} />}
      />
      <AnimatePresence>
        {searching && (
          <motion.div className="search-box" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <Search size={18} />
            <input autoFocus placeholder="Search title, shop, method, amount" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search transactions" />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="tx-layout">
      <div className="txp-aside">
      <div className="hello-row soft">
        <span className="hello">{rows.length} item{rows.length === 1 ? '' : 's'}</span>
        <div className="dropdown pay-filter">
          <button type="button" className={`chip ${pay ? 'on' : ''}`} onClick={() => setPayMenu((m) => !m)} aria-expanded={payMenu}>
            <CreditCard size={15} /> {pay === '__none' ? 'Not set' : pay || 'Any method'}
            <Tick />
          </button>
          <AnimatePresence>
            {payMenu && (
              <motion.div className="dropdown-menu left" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
                {['', ...methods, '__none'].map((m) => (
                  <button
                    key={m || 'any'}
                    type="button"
                    className={pay === m ? 'on' : ''}
                    onClick={() => {
                      setParam('pay', m)
                      setPayMenu(false)
                    }}
                  >
                    {m === '' ? 'Any method' : m === '__none' ? 'Not set' : m}
                    <Tick />
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <MonthPill label={monthLabel(month, 'short')} onPrev={() => stepMonth(-1)} onNext={() => stepMonth(1)} nextDisabled={isCurrentMonth} />
      </div>
      <div {...swipe}>
        <InkCard
          icon={TrendingUp}
          label={`${monthLabel(month, 'name')} Cash Flow`}
          value={net}
          pill={net >= 0 ? 'Net saved this month' : `${money(-net)} more spent than earned`}
          pillTone={net >= 0 ? 'pos' : 'neg'}
          tiles={[
            { icon: ArrowDownLeft, label: 'Income', value: summary.income, tone: 'income', onClick: () => setParam('type', 'incomes') },
            { icon: ArrowUpRight, label: 'Expenses', value: summary.spent, tone: 'expense', onClick: () => setParam('type', 'expenses') },
          ]}
        />
      </div>

      </div>
      <div className="txp-main">
      <Chips items={chips} value={filter} onChange={(v) => setParam('type', v)} label="Filter" />

      <section className="card list-card">
        {busy ? (
          <div className="rows-skeleton">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="bone row-bone" />
            ))}
          </div>
        ) : groups.length ? (
          <SwipeGroup>
            {groups.map(([day, list], gi) => (
              <div key={day} className="day-group">
                <div className="day-head">
                  <span>{dayHeading(day)}</span>
                  <span className="tabular">{money(sumAmt(list.filter((r) => r._type === 'incomes')) - sumAmt(list.filter((r) => r._type === 'expenses')))}</span>
                </div>
                <ul className="tx-list">
                  <AnimatePresence initial={false}>
                    {list.map((r, i) => (
                      <TxRow key={`${r._type}-${r.id}`} index={gi < 3 ? gi * 3 + i : 12} row={r} cat={catById[r.category_id]} />
                    ))}
                  </AnimatePresence>
                </ul>
              </div>
            ))}
            {rows.length > limit && (
              <button type="button" className="more-btn" onClick={() => setLimit((l) => l + PAGE)}>
                Show more ({rows.length - limit})
                <Tick />
              </button>
            )}
          </SwipeGroup>
        ) : (
          <Empty icon={Inbox} title={query ? 'No matches' : 'No transactions'} text={query ? 'Try another word or amount.' : `Nothing here for ${monthLabel(month)}.`} />
        )}
      </section>
      </div>
      </div>
    </Screen>
  )
}
