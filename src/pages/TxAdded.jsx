import { motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { money } from '../lib/format'
import { haptic } from '../lib/haptics'
import { sumAmt } from '../lib/insights'
import { sounds } from '../lib/sound'
import Money from '../ui/Money'
import { Bar, PrimaryBtn, RoundBtn, Screen, TopBar } from '../ui/kit'

const COLORS = ['#2480B0', '#28AC54', '#7044D4', '#E8890C', '#CC1C30', '#78B0D0']
const rand = (a, b) => a + Math.random() * (b - a)

export default function TxAdded() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const { categories, expenses } = useData()
  const reduce = useReducedMotion()
  const played = useRef(false)
  const income = state?.type === 'incomes'

  useEffect(() => {
    if (!state || played.current) return
    played.current = true
    if (income) {
      sounds.income()
      haptic([12, 70, 18])
    } else {
      sounds.expense()
      haptic(22)
    }
  }, [state, income])

  const confetti = useMemo(
    () => (reduce ? [] : Array.from({ length: 18 }, (_, i) => ({ id: i, x: rand(-160, 160), y: rand(-150, 40), r: rand(-200, 200), c: COLORS[i % COLORS.length], w: rand(5, 8), h: rand(12, 18), d: rand(0, 0.15) }))),
    [reduce],
  )

  if (!state) return <Navigate to="/" replace />
  const cat = categories.find((c) => c.id === state.categoryId)
  const spent = cat ? sumAmt(expenses.filter((e) => e.category_id === cat.id && e.month === state.date.slice(0, 7))) : 0
  const left = cat?.budget ? cat.budget - spent : null

  return (
    <Screen variant="sky" className="pg-narrow added" banners={false}>
      <TopBar left={<RoundBtn icon={X} label="Close" onClick={() => navigate('/', { replace: true })} className="glass" />} />
      <div className="added-hero">
        <div className="added-burst" aria-hidden="true">
          {confetti.map((p) => (
            <motion.span
              key={p.id}
              className="confetti-bit"
              style={{ background: p.c, width: p.w, height: p.h }}
              initial={{ x: 0, y: 0, rotate: 0, opacity: 0, scale: 0.4 }}
              animate={{ x: p.x, y: p.y, rotate: p.r, opacity: [0, 1, 1], scale: 1 }}
              transition={{ duration: 0.9, delay: 0.15 + p.d, ease: [0.2, 0.7, 0.3, 1] }}
            />
          ))}
          <motion.span className="added-halo" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 18 }} />
          <motion.span className="added-check" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 1.12, 1], opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.05 }}>
            <svg viewBox="0 0 52 52" width="52" height="52" aria-hidden="true">
              <motion.path d="M14 27 L22 35 L38 18" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.25, duration: 0.35 }} />
            </svg>
          </motion.span>
        </div>
        <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          {income ? 'Income Added!' : 'Transaction Added!'}
        </motion.h1>
        <motion.p className="muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
          {money(state.amount)} for {state.title} has been added to your {income ? 'income' : 'expenses'}.
        </motion.p>
      </div>

      <motion.section className="card info-list" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <div className="info-row">
          <span>Amount</span>
          <strong>
            <Money value={state.amount} hideable={false} />
          </strong>
        </div>
        <div className="info-row">
          <span>Category</span>
          <strong>{income ? 'Income' : state.categoryName || '—'}</strong>
        </div>
        <div className="info-row">
          <span>Date</span>
          <strong>{state.when}</strong>
        </div>
        {state.method && (
          <div className="info-row">
            <span>Payment</span>
            <strong>{state.method}</strong>
          </div>
        )}
        {left !== null && (
          <div className="info-budget">
            <div className="info-row">
              <span>{cat.name} budget left</span>
              <strong className={left < 0 ? 'neg' : ''}>
                <Money value={left} className="money-md" hideable={false} />
              </strong>
            </div>
            <Bar value={spent / cat.budget} tone={spent / cat.budget >= 0.9 ? 'neg' : 'primary'} />
          </div>
        )}
      </motion.section>

      <div className="added-actions">
        <PrimaryBtn type="button" onClick={() => navigate('/', { replace: true })}>
          Back to Home
        </PrimaryBtn>
        <button type="button" className="link-btn center" onClick={() => navigate('/add', { replace: true, state: null })}>
          Add another transaction
          <Tick />
        </button>
      </div>
    </Screen>
  )
}
