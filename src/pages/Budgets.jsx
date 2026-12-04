import { motion } from 'framer-motion'
import { Clock, PieChart, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOpenAI } from '../components/Layout'
import BudgetSheet from '../components/BudgetSheet'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { money, monthLabel } from '../lib/format'
import { budgets, daysLeftInMonth, sumAmt } from '../lib/insights'
import { InkCard } from '../ui/InkCard'
import Money from '../ui/Money'
import Orb from '../ui/Orb'
import { BackBtn, Bar, Empty, IconTile, RoundBtn, Screen, TopBar, rise } from '../ui/kit'

/** A Hisaab AI tip for the budget that needs attention most. */
function budgetTip(list, daysLeft) {
  const worst = list.find((b) => b.level !== 'ok')
  if (worst) {
    if (worst.level === 'over') return { text: `${worst.name} is ${money(worst.spent - worst.limit)} over budget. Pause it for the rest of the month to recover.`, ask: `How can I spend less on ${worst.name}?` }
    const perDay = Math.max(0, worst.left) / Math.max(1, daysLeft)
    return { text: `Keep ${worst.name} under ${money(Math.round(perDay / 10) * 10)} a day for the next ${daysLeft} days to stay within budget.`, ask: `How can I spend less on ${worst.name}?` }
  }
  if (list.length) return { text: 'Every budget is on track this month. Nice work! 🎉', ask: 'How can I save more?' }
  return { text: 'Set a monthly budget for your biggest categories and I will warn you before you overspend.', ask: 'Create a budget' }
}

export default function Budgets() {
  const { categories, expenses, month, busy } = useData()
  const navigate = useNavigate()
  const openAI = useOpenAI()
  const [sheet, setSheet] = useState({ open: false, category: null })
  const list = useMemo(() => budgets(categories, expenses, month), [categories, expenses, month])
  const total = sumAmt(list.map((b) => ({ amount: b.limit })))
  const spent = sumAmt(list.map((b) => ({ amount: b.spent })))
  const left = total - spent
  const days = daysLeftInMonth(month)
  const tip = budgetTip(list, days)

  return (
    <Screen variant="sky" className="pg-mid">
      <TopBar left={<BackBtn />} title="Budget Planner" right={<RoundBtn icon={Plus} label="Add a budget" onClick={() => setSheet({ open: true, category: null })} className="glass" />} />
      <InkCard
        icon={Clock}
        label={`${monthLabel(month, 'name')} Budget`}
        value={busy ? 0 : total}
        pill={total ? `${money(Math.abs(left))} ${left >= 0 ? 'left' : 'over'}${days ? ` · ${days} day${days === 1 ? '' : 's'} to go` : ''}` : 'No budgets yet'}
        pillTone={left >= 0 ? 'pos' : 'neg'}
        tiles={[
          { icon: PieChart, label: 'Spent', value: spent, tone: 'income' },
          { icon: Clock, label: 'Remaining', value: Math.max(0, left), tone: 'expense' },
        ]}
      />
      <div className="section-row">
        <h2 className="section-title">Category Budgets</h2>
        <button type="button" className="link-btn primary" onClick={() => navigate('/profile/categories')}>
          Edit
          <Tick />
        </button>
      </div>
      {list.length ? (
        <div className="budget-list">
          {list.map((b, i) => (
            <motion.button key={b.id} type="button" className="budget-row" {...rise(i)} onClick={() => setSheet({ open: true, category: b })}>
              <IconTile icon={b.icon} />
              <span className="budget-main">
                <span className="budget-top">
                  <strong>{b.name}</strong>
                  <span className="budget-amt">
                    <Money value={b.spent} decimals={false} /> <span className="muted">/ {money(b.limit)}</span>
                  </span>
                </span>
                <Bar value={b.pct} tone={b.level === 'ok' ? 'primary' : 'neg'} />
                <span className="budget-foot">
                  <span className={b.level === 'ok' ? 'pos' : 'neg'}>{b.level === 'over' ? 'Over limit' : b.level === 'near' ? 'Almost over limit' : 'On track'}</span>
                  <span className="muted">{Math.round(b.pct * 100)}%</span>
                </span>
              </span>
              <Tick />
            </motion.button>
          ))}
        </div>
      ) : (
        <section className="card">
          <Empty icon={PieChart} title="No budgets yet" text="Give a category a monthly limit and track it here." action={<button type="button" className="btn btn-primary" onClick={() => setSheet({ open: true, category: null })}>Add a budget<Tick /></button>} />
        </section>
      )}

      <motion.div className="ai-tip" {...rise(list.length + 1)}>
        <Orb size={40} />
        <p>{tip.text}</p>
        <button type="button" className="btn btn-primary small" onClick={() => openAI(tip.ask)}>
          Ask
          <Tick />
        </button>
      </motion.div>

      <BudgetSheet open={sheet.open} category={sheet.category} onClose={() => setSheet({ open: false, category: null })} />
    </Screen>
  )
}
