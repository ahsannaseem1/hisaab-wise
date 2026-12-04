import { motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, Bell, ChevronRight, List, ScanLine, TrendingUp, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Area, AreaChart, Bar as RBar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Sheet from '../components/Sheet'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { money, monthLabel, shiftMonth } from '../lib/format'
import { byCategory, byPayment, bySource, firstMonth, monthStats, sumAmt } from '../lib/insights'
import { buildNotifications, unreadCount, useReadIds } from '../lib/notify'
import { seriesColor } from '../lib/palette'
import Money from '../ui/Money'
import { Bar, Chips, Empty, IconTile, MonthPill, RoundBtn, Screen, TopBar, rise } from '../ui/kit'

const RANGES = [
  { value: 1, label: '1M' },
  { value: 3, label: '3M' },
  { value: 6, label: '6M' },
  { value: 12, label: '1Y' },
  { value: 0, label: 'All' },
]
const INCOME = '#28ac54'
const SPENT = '#e5484d'
const pct = (x) => (x === null || !Number.isFinite(x) ? '—' : `${Math.round(x * 100)}%`)
const compact = (v) => money(v, { compact: true })

function Tip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tip">
      <p className="chart-tip-label">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="chart-tip-row">
          <span className="dot" style={{ background: p.color || p.stroke || p.payload?.fill }} />
          <span>{p.name}</span>
          <strong className="tabular">{money(p.value)}</strong>
        </p>
      ))}
    </div>
  )
}

function Change({ now, before, good = 'up' }) {
  if (!before) return <small className="tile-change muted">no earlier data</small>
  const d = (now - before) / Math.abs(before)
  const up = d >= 0
  const positive = good === 'up' ? up : !up
  return (
    <small className={`tile-change ${positive ? 'pos' : 'neg'}`}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {Math.abs(Math.round(d * 100))}% vs before
    </small>
  )
}

function Donut({ rows, theme, total, label }) {
  const data = rows.slice(0, 6).map((r, i) => ({ name: r.name, value: r.amount, fill: r.color ? seriesColor(r.color, theme) : ['#28ac54', '#2480b0', '#7044d4', '#e8890c', '#0e9aa7', '#e5484d'][i % 6] }))
  return (
    <div className="donut">
      <ResponsiveContainer width="100%" height={170}>
        <PieChart>
          <Pie data={data} dataKey="value" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none" startAngle={90} endAngle={-270} animationDuration={800}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.fill} />
            ))}
          </Pie>
          <Tooltip content={<Tip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center">
        <small className="muted">{label}</small>
        <strong>{compact(total)}</strong>
      </div>
    </div>
  )
}

function BreakdownList({ rows, kind, theme }) {
  return (
    <div className="cat-list compact">
      {rows.slice(0, 8).map((c, i) => (
        <motion.div key={c.id} className="cat-row static" {...rise(i)}>
          <IconTile icon={c.icon} Icon={kind === 'income' ? TrendingUp : undefined} size={38} />
          <span className="cat-row-main">
            <span className="cat-row-top">
              <strong>{c.name}</strong>
              <Money value={c.amount} decimals={false} className="cat-row-amt" />
            </span>
            <Bar value={c.pct} hatched color={c.color ? seriesColor(c.color, theme) : kind === 'income' ? INCOME : undefined} />
            <span className="cat-row-pct">{Math.round(c.pct * 100)}%</span>
          </span>
        </motion.div>
      ))}
    </div>
  )
}

function PaySplit({ title, rows }) {
  if (!rows.length) return null
  return (
    <div className="pay-split">
      <small className="muted split-title">{title}</small>
      {rows.map((p) => (
        <div key={p.name} className="pay-split-row">
          <span className="pay-split-name">{p.name}</span>
          <Bar value={p.pct} tone={p.name === 'Not set' ? 'warn' : 'primary'} />
          <span className="pay-split-amt">
            {compact(p.amount)} <small>{Math.round(p.pct * 100)}%</small>
          </span>
        </div>
      ))}
    </div>
  )
}

/** Month detail sheet: the 4 numbers, breakdowns, payment split, day by day, top 5, link to Transactions. */
function MonthSheet({ m, onClose }) {
  const data = useData()
  const { categories, setMonth } = data
  const { theme } = useTheme()
  const navigate = useNavigate()
  if (!m) return <Sheet open={false} onClose={onClose} title="" />
  const s = monthStats(m, data)
  const [y, mo] = m.split('-').map(Number)
  const days = new Date(y, mo, 0).getDate()
  const daily = Array.from({ length: days }, (_, i) => {
    const d = `${m}-${String(i + 1).padStart(2, '0')}`
    return { day: i + 1, spent: sumAmt(s.ex.filter((e) => e.spent_on === d)) }
  })
  const top = [...s.ex].sort((a, b) => b.amount - a.amount).slice(0, 5)
  const cats = byCategory(s.ex, categories)
  const src = bySource(s.inc)
  return (
    <Sheet open onClose={onClose} title={monthLabel(m)}>
      <div className="month-sheet">
        <div className="sum-tiles">
          <div className="sum-tile">
            <small>Income</small>
            <strong className="pos">{money(s.income)}</strong>
          </div>
          <div className="sum-tile">
            <small>Expenses</small>
            <strong>{money(s.spent)}</strong>
          </div>
          <div className="sum-tile">
            <small>Net saved</small>
            <strong className={s.net >= 0 ? 'pos' : 'neg'}>{money(s.net)}</strong>
          </div>
          <div className="sum-tile">
            <small>Savings rate</small>
            <strong>{pct(s.rate)}</strong>
          </div>
        </div>
        <section className="card">
          <div className="card-head">
            <h2>Day by day</h2>
          </div>
          <ResponsiveContainer width="100%" height={140}>
            <BarChart data={daily} margin={{ top: 4, right: 0, left: -24, bottom: 0 }}>
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} interval={4} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--muted)' }} axisLine={false} tickLine={false} tickFormatter={(v) => (v ? compact(v).replace(/^\S+ /, '') : '')} />
              <Tooltip content={<Tip />} cursor={{ fill: 'rgba(127,127,127,0.08)' }} />
              <RBar dataKey="spent" name="Spent" fill={SPENT} radius={[4, 4, 0, 0]} maxBarSize={9} animationDuration={700} />
            </BarChart>
          </ResponsiveContainer>
        </section>
        {cats.length > 0 && (
          <section className="card">
            <div className="card-head">
              <h2>Expenses by category</h2>
            </div>
            <BreakdownList rows={cats} theme={theme} />
          </section>
        )}
        {src.length > 0 && (
          <section className="card">
            <div className="card-head">
              <h2>Income by source</h2>
            </div>
            <BreakdownList rows={src} kind="income" theme={theme} />
          </section>
        )}
        <section className="card">
          <div className="card-head">
            <h2>Payment methods</h2>
          </div>
          <PaySplit title="Expenses" rows={byPayment(s.ex)} />
          <PaySplit title="Income" rows={byPayment(s.inc)} />
        </section>
        {top.length > 0 && (
          <section className="card">
            <div className="card-head">
              <h2>Top 5 expenses</h2>
            </div>
            <ol className="big-list">
              {top.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => (onClose(), navigate(`/t/expenses/${e.id}`))}>
                    <span className="grow">
                      <strong>{e.title}</strong>
                      <small className="muted">
                        {categories.find((c) => c.id === e.category_id)?.name} · {new Date(e.spent_on).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </small>
                    </span>
                    <span className="tx-amount">{money(e.amount)}</span>
                    <Tick />
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
        <button
          type="button"
          className="btn-primary-lg"
          onClick={() => {
            setMonth(m)
            onClose()
            navigate('/transactions')
          }}
        >
          <List size={18} /> See {monthLabel(m, 'name')} transactions
          <Tick />
        </button>
      </div>
    </Sheet>
  )
}

export default function Insights() {
  const data = useData()
  const { expenses, incomes, loans, categories, deductLoans, month, stepMonth, isCurrentMonth, busy } = data
  const { theme } = useTheme()
  const navigate = useNavigate()
  const read = useReadIds()
  const unread = useMemo(() => unreadCount(buildNotifications(data), read), [data, read])
  const [range, setRange] = useState(6)
  const [selected, setSelected] = useState(null) // month picked on the chart
  const [sheet, setSheet] = useState(null)

  const months = useMemo(() => {
    const first = firstMonth(data) || month
    let n = range
    if (!n) {
      const [y1, m1] = first.split('-').map(Number)
      const [y2, m2] = month.split('-').map(Number)
      n = Math.max(1, (y2 - y1) * 12 + (m2 - m1) + 1)
    }
    return Array.from({ length: n }, (_, i) => shiftMonth(month, i - n + 1))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, month, expenses, incomes])
  const stats = useMemo(() => months.map((m) => monthStats(m, { expenses, incomes })), [months, expenses, incomes])
  const prevStats = useMemo(() => months.map((m) => monthStats(shiftMonth(m, -months.length), { expenses, incomes })), [months, expenses, incomes])
  const tot = (list) => ({ income: sumAmt(list.map((s) => ({ amount: s.income }))), spent: sumAmt(list.map((s) => ({ amount: s.spent }))) })
  const T = tot(stats)
  const P = tot(prevStats)
  const net = T.income - T.spent
  const rate = T.income ? net / T.income : null
  const prevNet = P.income - P.spent
  const prevRate = P.income ? prevNet / P.income : null

  // closing balance over time (same rule as Home: income − expenses − paid loans when that setting is on)
  const trend = useMemo(() => {
    let running = 0
    const first = firstMonth(data)
    const all = []
    if (first) for (let m = first; m <= month; m = shiftMonth(m, 1)) all.push(m)
    const map = {}
    for (const m of all) {
      const s = monthStats(m, { expenses, incomes })
      const paid = deductLoans ? sumAmt(loans.filter((l) => l.month === m && l.status === 'paid')) : 0
      running += s.net - paid
      map[m] = running
    }
    return months.map((m) => ({ label: monthLabel(m, 'short'), balance: map[m] ?? 0 }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [months, expenses, incomes, loans, deductLoans, month])

  const exRange = stats.flatMap((s) => s.ex)
  const incRange = stats.flatMap((s) => s.inc)
  const cats = useMemo(() => byCategory(exRange, categories), [exRange, categories])
  const src = useMemo(() => bySource(incRange), [incRange])
  const sel = selected && months.includes(selected) ? selected : month
  const biggest = [...(stats.find((s) => s.m === sel)?.ex || [])].sort((a, b) => b.amount - a.amount).slice(0, 5)
  const chart = stats.map((s) => ({ m: s.m, label: monthLabel(s.m, 'short'), income: s.income, spent: s.spent, net: s.net }))
  const ink = theme === 'dark' ? { grid: 'rgba(255,255,255,0.07)', axis: '#8b939b', line: '#f2f4f6' } : { grid: 'rgba(0,0,0,0.06)', axis: '#86868b', line: '#121212' }

  return (
    <Screen variant="soft" className="pg-wide">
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
      <div className="hello-row soft">
        <span className="hello">{range === 1 ? monthLabel(month) : `${monthLabel(months[0], 'short')} – ${monthLabel(month, 'short')}`}</span>
        <MonthPill label={monthLabel(month, 'short')} onPrev={() => stepMonth(-1)} onNext={() => stepMonth(1)} nextDisabled={isCurrentMonth} />
      </div>
      <Chips id="ins-range" items={RANGES} value={range} onChange={setRange} label="Range" />

      <div className="sum-tiles">
        <motion.div className="sum-tile" {...rise(0)}>
          <small>Income</small>
          <Money value={busy ? 0 : T.income} decimals={false} count className="pos" />
          <Change now={T.income} before={P.income} />
        </motion.div>
        <motion.div className="sum-tile" {...rise(1)}>
          <small>Expenses</small>
          <Money value={busy ? 0 : T.spent} decimals={false} count />
          <Change now={T.spent} before={P.spent} good="down" />
        </motion.div>
        <motion.div className="sum-tile" {...rise(2)}>
          <small>Net saved</small>
          <Money value={busy ? 0 : net} decimals={false} count className={net >= 0 ? 'pos' : 'neg'} />
          <Change now={net} before={prevNet} />
        </motion.div>
        <motion.div className="sum-tile" {...rise(3)}>
          <small>Savings rate</small>
          <strong className="tabular">{pct(rate)}</strong>
          {prevRate !== null && rate !== null ? (
            <small className={`tile-change ${rate >= prevRate ? 'pos' : 'neg'}`}>
              {rate >= prevRate ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {Math.abs(Math.round((rate - prevRate) * 100))} pts vs before
            </small>
          ) : (
            <small className="tile-change muted">no earlier data</small>
          )}
        </motion.div>
      </div>

      <div className="ins-grid">
      <section className="card span-2">
        <div className="card-head">
          <h2>Income vs expenses</h2>
          <span className="legend">
            <i style={{ background: INCOME }} /> In <i style={{ background: SPENT }} /> Out <i className="line" style={{ background: ink.line }} /> Net
          </span>
        </div>
        <ResponsiveContainer width="100%" height={210}>
          <ComposedChart data={chart} margin={{ top: 8, right: 0, left: -16, bottom: 0 }} barGap={2} onClick={(e) => e?.activePayload?.[0] && setSelected(e.activePayload[0].payload.m)}>
            <CartesianGrid stroke={ink.grid} vertical={false} />
            <XAxis dataKey="label" tick={{ fill: ink.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: ink.axis, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => compact(v).replace(/^\S+ /, '')} />
            <Tooltip content={<Tip />} cursor={{ fill: 'rgba(127,127,127,0.08)' }} />
            <RBar dataKey="income" name="Income" radius={[5, 5, 0, 0]} maxBarSize={16} animationDuration={700}>
              {chart.map((d) => (
                <Cell key={d.m} fill={INCOME} fillOpacity={d.m === sel ? 1 : 0.55} />
              ))}
            </RBar>
            <RBar dataKey="spent" name="Expenses" radius={[5, 5, 0, 0]} maxBarSize={16} animationDuration={700}>
              {chart.map((d) => (
                <Cell key={d.m} fill={SPENT} fillOpacity={d.m === sel ? 1 : 0.55} />
              ))}
            </RBar>
            <Line type="monotone" dataKey="net" name="Net saved" stroke={ink.line} strokeWidth={1.8} dot={{ r: 2.5 }} animationDuration={900} />
          </ComposedChart>
        </ResponsiveContainer>
        <p className="hint">Tap a month to select it · selected: {monthLabel(sel)}</p>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Cash flow trend</h2>
          <span className="muted small-note">closing balance</span>
        </div>
        <ResponsiveContainer width="100%" height={150}>
          <AreaChart data={trend} margin={{ top: 8, right: 0, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id="bal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" tick={{ fill: ink.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: ink.axis, fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => compact(v).replace(/^\S+ /, '')} />
            <Tooltip content={<Tip />} />
            <Area type="monotone" dataKey="balance" name="Balance" stroke="var(--primary)" strokeWidth={2} fill="url(#bal)" animationDuration={900} />
          </AreaChart>
        </ResponsiveContainer>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Where the money went</h2>
        </div>
        {cats.length ? (
          <>
            <Donut rows={cats} theme={theme} total={T.spent} label="Spent" />
            <BreakdownList rows={cats} theme={theme} />
          </>
        ) : (
          <Empty icon={Wallet} title="No expenses in this range" />
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Where it came from</h2>
        </div>
        {src.length ? (
          <>
            <Donut rows={src} theme={theme} total={T.income} label="Income" />
            <BreakdownList rows={src} kind="income" theme={theme} />
          </>
        ) : (
          <Empty icon={TrendingUp} title="No income in this range" />
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Payment methods</h2>
        </div>
        <PaySplit title="Expenses" rows={byPayment(exRange)} />
        <PaySplit title="Income" rows={byPayment(incRange)} />
      </section>

      {biggest.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Biggest expenses</h2>
            <span className="muted small-note">{monthLabel(sel)}</span>
          </div>
          <ol className="big-list">
            {biggest.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => navigate(`/t/expenses/${e.id}`)}>
                  <span className="grow">
                    <strong>{e.title}</strong>
                    <small className="muted">
                      {categories.find((c) => c.id === e.category_id)?.name} · {new Date(e.spent_on).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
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

      </div>
      <section className="card month-list">
        <div className="card-head">
          <h2>Month by month</h2>
        </div>
        {[...stats].reverse().map((s, i) => {
          const before = monthStats(shiftMonth(s.m, -1), { expenses, incomes }).spent
          const ch = before ? (s.spent - before) / before : null
          return (
            <motion.button key={s.m} type="button" className="mt-row-btn" onClick={() => setSheet(s.m)} {...rise(i)}>
              <span className="mt-month">
                <strong>{monthLabel(s.m, 'name')}</strong>
                <small className="muted">{s.m.slice(0, 4)}</small>
              </span>
              <span className="mt-nums">
                <span>
                  <small>In</small>
                  <b className="pos">{compact(s.income)}</b>
                </span>
                <span>
                  <small>Out</small>
                  <b>{compact(s.spent)}</b>
                </span>
                <span>
                  <small>Net</small>
                  <b className={s.net >= 0 ? 'pos' : 'neg'}>{compact(s.net)}</b>
                </span>
              </span>
              <span className="mt-side">
                <small className="muted">{pct(s.rate)} saved</small>
                {ch !== null && (
                  <small className={ch <= 0 ? 'pos' : 'neg'}>
                    {ch <= 0 ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}
                    {Math.abs(Math.round(ch * 100))}%
                  </small>
                )}
              </span>
              <ChevronRight size={16} className="muted" />
              <Tick />
            </motion.button>
          )
        })}
        <div className="mt-total">
          <strong>Total</strong>
          <span className="pos">{compact(T.income)}</span>
          <span>{compact(T.spent)}</span>
          <span className={net >= 0 ? 'pos' : 'neg'}>{compact(net)}</span>
          <small className="muted">{pct(rate)} saved</small>
        </div>
      </section>

      <MonthSheet m={sheet} onClose={() => setSheet(null)} />
    </Screen>
  )
}
