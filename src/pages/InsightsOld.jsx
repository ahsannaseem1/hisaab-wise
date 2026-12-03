import { motion, useReducedMotion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import AnimatedNumber from '../components/AnimatedNumber'
import MonthSwitcher from '../components/MonthSwitcher'
import { InsightsSkeleton } from '../components/Skeletons'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { money, monthLabel } from '../lib/format'
import { PALETTE, seriesColor } from '../lib/palette'
import { monthRange, summarize } from '../lib/stats'
import Tick from '../components/Tick'

const ink = {
  light: { grid: '#e6e5ef', axis: '#6b6a80', surface: '#ffffff', zero: '#b9b8c8' },
  dark: { grid: '#26263a', axis: '#9d9cb4', surface: '#15151f', zero: '#4a4a63' },
}

const fade = (i) => ({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 * i, type: 'spring', stiffness: 220, damping: 24 } })

function ChartTip({ active, payload, label, labelFormat }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tip">
      <p className="chart-tip-label">{labelFormat ? labelFormat(label) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey ?? p.name} className="chart-tip-row">
          <span className="dot" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}</span>
          <strong className="tabular">{money(p.value)}</strong>
        </p>
      ))}
    </div>
  )
}

const compact = (v) => money(v, { compact: true })

export default function Insights() {
  const { categories, expenses, incomes, loans, month, deductLoans, busy } = useData()
  const { theme } = useTheme()
  const t = ink[theme]
  const [range, setRange] = useState(6)
  const anim = !useReducedMotion()
  const pal = (i) => (theme === 'dark' ? PALETTE[i].dark : PALETTE[i].light)

  const months = useMemo(() => monthRange(month, range), [month, range])
  const series = useMemo(
    () =>
      months.map((m) => {
        const s = summarize({ month: m, expenses, incomes, loans, deductLoans })
        const row = { month: m, label: monthLabel(m, 'short'), income: s.income, spent: s.spent, balance: s.balance }
        for (const c of categories) row[c.id] = s.byCategory[c.id] || 0
        return row
      }),
    [months, expenses, incomes, loans, deductLoans, categories],
  )

  const current = series[series.length - 1]
  const active = series.filter((r) => r.income || r.spent)
  const avgSpent = active.length ? active.reduce((s, r) => s + r.spent, 0) / active.length : 0
  const avgIncome = active.length ? active.reduce((s, r) => s + r.income, 0) / active.length : 0
  const best = active.reduce((b, r) => (!b || r.balance > b.balance ? r : b), null)
  const totalSpent = series.reduce((s, r) => s + r.spent, 0)

  const donut = categories.map((c) => ({ name: c.name, value: current?.[c.id] || 0, fill: seriesColor(c.color, theme) })).filter((d) => d.value > 0)
  const donutTotal = donut.reduce((s, d) => s + d.value, 0)

  const top = expenses
    .filter((e) => e.month === month)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6)
  const topMax = top[0]?.amount || 1
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]))

  const hasSeries = active.length > 0
  const noSeries = <p className="muted empty-chart">No income or spending in the last {range} months</p>
  const axisProps = { tick: { fill: t.axis, fontSize: 11 }, axisLine: false, tickLine: false }

  if (busy)
    return (
      <div className="page">
        <div className="page-head">
          <MonthSwitcher />
        </div>
        <InsightsSkeleton />
      </div>
    )

  return (
    <div className="page">
      <div className="page-head">
        <MonthSwitcher />
        <div className="segmented small">
          {[6, 12].map((n) => (
            <button key={n} className={range === n ? 'active' : ''} onClick={() => setRange(n)}>
              {range === n && <motion.span layoutId="range-pill" className="segmented-pill" />}
              <span>{n} months</span>
              <Tick />
            </button>
          ))}
        </div>
      </div>

      <div className="stat-grid">
        {[
          { label: 'Avg. monthly spend', v: avgSpent },
          { label: 'Avg. monthly income', v: avgIncome },
          { label: `Spent in ${range} months`, v: totalSpent },
          { label: best ? `Best month · ${monthLabel(best.month, 'short')}` : 'Best month', v: best?.balance || 0 },
        ].map((s, i) => (
          <motion.div key={s.label} className="card stat" {...fade(i)}>
            <small className="muted">{s.label}</small>
            <strong>
              <AnimatedNumber value={s.v} />
            </strong>
          </motion.div>
        ))}
      </div>

      <div className="chart-grid">
        <motion.section className="card chart-card wide" {...fade(4)}>
          <h3>Income vs spending</h3>
          {hasSeries ? (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} barGap={2} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke={t.grid} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis tickFormatter={compact} width={78} {...axisProps} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: t.grid, opacity: 0.5 }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 13, color: t.axis }} />
                  <Bar dataKey="income" name="Income" fill={pal(0)} radius={[4, 4, 0, 0]} isAnimationActive={anim} animationDuration={900} />
                  <Bar dataKey="spent" name="Spent" fill={pal(1)} radius={[4, 4, 0, 0]} isAnimationActive={anim} animationDuration={900} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            noSeries
          )}
        </motion.section>

        <motion.section className="card chart-card" {...fade(5)}>
          <h3>Where the money went · {monthLabel(month, 'short')}</h3>
          {donut.length ? (
            <div className="donut-wrap">
              <div className="donut-box">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donut}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="62%"
                      outerRadius="92%"
                      paddingAngle={2}
                      stroke={t.surface}
                      strokeWidth={2}
                      cornerRadius={4}
                      isAnimationActive={anim}
                      animationDuration={900}
                    >
                      {donut.map((d) => (
                        <Cell key={d.name} fill={d.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <small className="muted">Spent</small>
                  <strong className="tabular">{money(donutTotal, { compact: true })}</strong>
                </div>
              </div>
              <ul className="legend-list">
                {donut.map((d) => (
                  <li key={d.name}>
                    <span className="dot" style={{ background: d.fill }} />
                    <span>{d.name}</span>
                    <span className="muted tabular">{Math.round((d.value / donutTotal) * 100)}%</span>
                    <strong className="tabular">{money(d.value)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="muted empty-chart">No expenses in {monthLabel(month)}</p>
          )}
        </motion.section>

        <motion.section className="card chart-card" {...fade(6)}>
          <h3>Biggest expenses · {monthLabel(month, 'short')}</h3>
          {top.length ? (
            <ul className="top-list">
              {top.map((e, i) => (
                <li key={e.id}>
                  <div className="top-row">
                    <span>{e.title}</span>
                    <strong className="tabular">{money(e.amount)}</strong>
                  </div>
                  <div className="top-track">
                    <motion.div
                      className="top-fill"
                      style={{ background: seriesColor(catById[e.category_id]?.color, theme) }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(e.amount / topMax) * 100}%` }}
                      transition={{ delay: 0.3 + i * 0.06, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                  <small className="muted">{catById[e.category_id]?.name}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted empty-chart">No expenses in {monthLabel(month)}</p>
          )}
        </motion.section>

        <motion.section className="card chart-card wide" {...fade(7)}>
          <h3>Spending by category</h3>
          {hasSeries ? (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke={t.grid} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis tickFormatter={compact} width={78} {...axisProps} />
                  <Tooltip content={<ChartTip />} cursor={{ fill: t.grid, opacity: 0.5 }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 13, color: t.axis }} />
                  {categories.map((c, i) => (
                    <Bar
                      key={c.id}
                      dataKey={c.id}
                      name={c.name}
                      stackId="cat"
                      fill={seriesColor(c.color, theme)}
                      stroke={t.surface}
                      strokeWidth={2}
                      radius={i === categories.length - 1 ? [4, 4, 0, 0] : 0}
                      isAnimationActive={anim}
                      animationDuration={900}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            noSeries
          )}
        </motion.section>

        <motion.section className="card chart-card wide" {...fade(8)}>
          <h3>Closing balance trend</h3>
          {hasSeries ? (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid vertical={false} stroke={t.grid} />
                  <XAxis dataKey="label" {...axisProps} />
                  <YAxis tickFormatter={compact} width={78} {...axisProps} />
                  <ReferenceLine y={0} stroke={t.zero} />
                  <Tooltip content={<ChartTip />} cursor={{ stroke: t.axis, strokeDasharray: '4 4' }} />
                  <Line
                    type="monotone"
                    dataKey="balance"
                    name="Closing balance"
                    stroke={pal(6)}
                    strokeWidth={2}
                    dot={{ r: 4, fill: pal(6), stroke: t.surface, strokeWidth: 2 }}
                    activeDot={{ r: 6, stroke: t.surface, strokeWidth: 2 }}
                    isAnimationActive={anim}
                    animationDuration={1100}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            noSeries
          )}
        </motion.section>

        <motion.section className="card chart-card wide" {...fade(9)}>
          <h3>Month by month</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Income</th>
                  <th>Spent</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {[...series].reverse().map((r) => (
                  <tr key={r.month}>
                    <td>{monthLabel(r.month, 'short')}</td>
                    <td className="tabular">{money(r.income)}</td>
                    <td className="tabular">{money(r.spent)}</td>
                    <td className={`tabular ${r.balance < 0 ? 'neg' : ''}`}>{money(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.section>
      </div>
    </div>
  )
}
