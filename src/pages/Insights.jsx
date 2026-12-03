import { motion } from 'framer-motion'
import { Bell, ScanLine, TrendingUp, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { money, monthLabel } from '../lib/format'
import { byCategory, byPayment, dateOf, rangeSeries, sumAmt } from '../lib/insights'
import { buildNotifications, unreadCount, useReadIds } from '../lib/notify'
import { monthRange, summarize } from '../lib/stats'
import Money from '../ui/Money'
import { Bar, Empty, IconTile, RoundBtn, Screen, Segmented, TopBar, rise } from '../ui/kit'

const RANGES = ['7D', '1M', '3M', '1Y', 'ALL']
const RANGE_LABEL = { '7D': 'Last 7 days', '1M': 'Last 30 days', '3M': 'Last 3 months', '1Y': 'Last 12 months', ALL: 'All time' }

function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tip">
      <p className="chart-tip-label">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="chart-tip-row">
          <span className="dot" style={{ background: p.color || p.stroke }} />
          <span>{p.name}</span>
          <strong className="tabular">{money(p.value)}</strong>
        </p>
      ))}
    </div>
  )
}

export default function Insights() {
  const data = useData()
  const { expenses, incomes, loans, categories, deductLoans, month, busy } = data
  const { theme } = useTheme()
  const navigate = useNavigate()
  const read = useReadIds()
  const unread = useMemo(() => unreadCount(buildNotifications(data), read), [data, read])
  const [kind, setKind] = useState('expenses')
  const [range, setRange] = useState('3M')
  const rows = kind === 'expenses' ? expenses : incomes

  const series = useMemo(() => {
    const s = rangeSeries(rows, range)
    return { ...s, max: Math.max(0, ...s.points.map((p) => p.value)) }
  }, [rows, range])
  const inRange = useMemo(() => rows.filter((r) => dateOf(r) >= series.from), [rows, series.from])
  const total = sumAmt(inRange)
  const parts = useMemo(() => {
    if (kind === 'expenses') return byCategory(inRange, categories)
    // income: by source (title)
    const map = new Map()
    for (const r of inRange) map.set(r.title, (map.get(r.title) || 0) + r.amount)
    return [...map.entries()].map(([name, amount]) => ({ id: name, name, amount, pct: total ? amount / total : 0, icon: 'wallet' })).sort((a, b) => b.amount - a.amount)
  }, [kind, inRange, categories, total])
  const pay = useMemo(() => byPayment(inRange), [inRange])

  const months = useMemo(() => monthRange(month, 6), [month])
  const monthly = useMemo(
    () => months.map((m) => {
      const s = summarize({ month: m, expenses, incomes, loans, deductLoans })
      return { m, label: monthLabel(m, 'short'), income: s.income, spent: s.spent, balance: s.balance }
    }),
    [months, expenses, incomes, loans, deductLoans],
  )
  const biggest = useMemo(() => [...expenses].filter((e) => dateOf(e) >= series.from).sort((a, b) => b.amount - a.amount).slice(0, 5), [expenses, series.from])

  const ink = theme === 'dark' ? { grid: '#23282e', axis: '#8b939b' } : { grid: '#ececec', axis: '#86868b' }
  const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#2480b0'

  return (
    <Screen variant="soft">
      <TopBar
        title="Insights"
        large
        right={
          <>
            <RoundBtn icon={ScanLine} label="Scan receipt" onClick={() => navigate('/scan')} />
            <RoundBtn icon={Bell} label="Notifications" badge={unread} onClick={() => navigate('/notifications')} />
          </>
        }
      />
      <Segmented
        id="ins"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'expenses', label: 'Expense' },
          { value: 'incomes', label: 'Income' },
        ]}
      />
      <div className="ins-total">
        <span className="muted">{RANGE_LABEL[range]}</span>
        <Money value={busy ? 0 : total} count className="money-xl" />
      </div>
      <div className="area-chart" aria-label={`${kind === 'expenses' ? 'Spending' : 'Income'} over ${RANGE_LABEL[range].toLowerCase()}`}>
        <ResponsiveContainer width="100%" height={190}>
          <AreaChart data={series.points} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={primary} stopOpacity={0.18} />
                <stop offset="100%" stopColor={primary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" hide />
            <YAxis hide domain={[(min) => Math.max(0, min - (series.max - min) * 0.6), (max) => max * 1.08]} />
            <Tooltip content={<Tip />} cursor={{ stroke: primary, strokeOpacity: 0.3 }} />
            <Area type="monotone" dataKey="value" name={kind === 'expenses' ? 'Spent' : 'Income'} stroke={primary} strokeWidth={1.6} fill="url(#areaFill)" animationDuration={700} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="range-bar" role="tablist" aria-label="Range">
        {RANGES.map((r) => (
          <button key={r} type="button" role="tab" aria-selected={range === r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
            {range === r && <motion.span layoutId="range-pill" className="segmented-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span>{r === '7D' ? '7 D' : r}</span>
            <Tick />
          </button>
        ))}
      </div>

      <h2 className="section-title">{kind === 'expenses' ? 'Spending By Category' : 'Income By Source'}</h2>
      {parts.length ? (
        <div className="cat-list">
          {parts.slice(0, 8).map((c, i) => (
            <motion.button key={c.id} type="button" className="cat-row" {...rise(i)} onClick={() => kind === 'expenses' && navigate(`/transactions?type=${c.id}`)}>
              <IconTile icon={c.icon} Icon={kind === 'incomes' ? TrendingUp : undefined} />
              <span className="cat-row-main">
                <span className="cat-row-top">
                  <strong>{c.name}</strong>
                  <Money value={c.amount} className="cat-row-amt" />
                </span>
                <Bar value={c.pct} hatched />
                <span className="cat-row-pct">{Math.round(c.pct * 100)}%</span>
              </span>
              <Tick />
            </motion.button>
          ))}
        </div>
      ) : (
        <section className="card">
          <Empty icon={Wallet} title="Nothing in this range" text="Try a longer range." />
        </section>
      )}

      {pay.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{kind === 'expenses' ? 'Cash vs card vs bank' : 'Cash vs bank'}</h2>
          </div>
          <div className="pay-split">
            {pay.map((p) => (
              <div key={p.name} className="pay-split-row">
                <span className="pay-split-name">{p.name}</span>
                <Bar value={p.pct} tone={p.name === 'Not set' ? 'warn' : 'primary'} />
                <span className="pay-split-amt">
                  <Money value={p.amount} decimals={false} /> <small>{Math.round(p.pct * 100)}%</small>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Income vs spending</h2>
          <span className="muted small-note">Last 6 months</span>
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={monthly} margin={{ top: 6, right: 0, left: -18, bottom: 0 }} barGap={3}>
            <CartesianGrid stroke={ink.grid} vertical={false} />
            <XAxis dataKey="label" tick={{ fill: ink.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: ink.axis, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => money(v, { compact: true }).replace(/^Rs /, '')} />
            <Tooltip content={<Tip />} cursor={{ fill: 'rgba(127,127,127,0.08)' }} />
            <RBar dataKey="income" name="Income" fill="#28ac54" radius={[6, 6, 0, 0]} maxBarSize={18} />
            <RBar dataKey="spent" name="Spent" fill={primary} radius={[6, 6, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      {biggest.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Biggest expenses</h2>
            <span className="muted small-note">{RANGE_LABEL[range]}</span>
          </div>
          <ol className="big-list">
            {biggest.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => navigate(`/t/expenses/${e.id}`)}>
                  <span className="grow">
                    <strong>{e.title}</strong>
                    <small className="muted">
                      {categories.find((c) => c.id === e.category_id)?.name} · {new Date(dateOf(e)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </small>
                  </span>
                  <Money value={e.amount} decimals={false} className="tx-amount" />
                  <Tick />
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Month by month</h2>
        </div>
        <div className="month-table" role="table">
          <div className="mt-row mt-head" role="row">
            <span role="columnheader">Month</span>
            <span role="columnheader">Income</span>
            <span role="columnheader">Spent</span>
            <span role="columnheader">Balance</span>
          </div>
          {[...monthly].reverse().map((r) => (
            <div key={r.m} className="mt-row" role="row">
              <span role="cell">{r.label}</span>
              <span role="cell" className="pos">{money(r.income, { compact: true })}</span>
              <span role="cell">{money(r.spent, { compact: true })}</span>
              <span role="cell" className={r.balance < 0 ? 'neg' : ''}>{money(r.balance, { compact: true })}</span>
            </div>
          ))}
        </div>
      </section>
    </Screen>
  )
}
