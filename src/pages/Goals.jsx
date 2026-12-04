import { AnimatePresence, motion } from 'framer-motion'
import { Car, Gift, GraduationCap, Heart, Home, Laptop, Loader2, Minus, Pencil, Plane, Plus, ShieldCheck, Smartphone, Target, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import Sheet from '../components/Sheet'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { cleanAmount, formatAmount } from '../lib/amount'
import { MAX_AMOUNT } from '../lib/errors'
import { getCurrency, money, parseAmount, todayISO } from '../lib/format'
import { goalStats } from '../lib/insights'
import { sounds } from '../lib/sound'
import Money from '../ui/Money'
import { BackBtn, Bar, Empty, IconTile, PrimaryBtn, RoundBtn, Screen, TopBar, rise } from '../ui/kit'

export const GOAL_ICONS = { shield: ShieldCheck, travel: Plane, laptop: Laptop, home: Home, car: Car, gift: Gift, education: GraduationCap, phone: Smartphone, heart: Heart, target: Target }
const GOAL_COLORS = ['#28AC54', '#2480B0', '#7044D4', '#E8890C', '#CC1C30', '#0E9AA7']

function Ring({ pct }) {
  const r = 70
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 170 170" className="ring" aria-hidden="true">
      <defs>
        <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--sky-2)" />
          <stop offset="100%" stopColor="#5ab8ee" />
        </linearGradient>
      </defs>
      <circle cx="85" cy="85" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="14" />
      <motion.circle cx="85" cy="85" r={r} fill="none" stroke="url(#ringGrad)" strokeWidth="14" strokeLinecap="round" transform="rotate(-90 85 85)" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(1, pct)) }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
    </svg>
  )
}

function GoalSheet({ open, goal, onClose }) {
  const { goals, save, remove } = useData()
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [date, setDate] = useState('')
  const [icon, setIcon] = useState('target')
  const [color, setColor] = useState(GOAL_COLORS[1])
  const [busy, setBusy] = useState(false)
  const locked = useRef(false) // one tap = one save (see AddTx)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    locked.current = false
    setName(goal?.name || '')
    setTarget(goal ? cleanAmount(String(goal.target)) : '')
    setDate(goal?.target_date || '')
    setIcon(goal?.icon || 'target')
    setColor(goal?.color || GOAL_COLORS[goals.length % GOAL_COLORS.length])
    setConfirm(false)
    setError('')
  }, [open, goal, goals.length])

  const submit = async (e) => {
    e.preventDefault()
    const n = parseAmount(target)
    if (!name.trim()) return setError('Give your goal a name')
    if (name.trim().length > 60) return setError('Keep the name under 60 characters')
    if (!(n > 0)) return setError('Enter a target amount')
    if (n > MAX_AMOUNT) return setError('That amount is too large')
    if (locked.current) return
    locked.current = true
    setBusy(true)
    try {
      await save('goals', { ...(goal ? { id: goal.id } : {}), name: name.trim(), target: n, target_date: date || null, icon, color })
      sounds.success()
      toast.success(goal ? 'Goal updated' : `Goal created: ${name.trim()}`)
      onClose()
    } catch (err) {
      locked.current = false
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const del = async () => {
    if (!confirm) return setConfirm(true)
    setBusy(true)
    try {
      await remove('goals', goal.id)
      sounds.remove()
      toast.success(`Deleted ${goal.name}`)
      onClose()
    } catch (err) {
      locked.current = false
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={goal ? 'Edit goal' : 'New savings goal'}>
      <form className="entry-form" onSubmit={submit}>
        <div className="field">
          <label htmlFor="goal-name">Goal</label>
          <input id="goal-name" className="input" placeholder="e.g. Emergency fund, Umrah, New bike" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="goal-target">Target amount</label>
          <div className="login-field">
            <span className="muted">{getCurrency()}</span>
            <input id="goal-target" inputMode="decimal" placeholder="e.g. 300,000" value={formatAmount(target)} onChange={(e) => setTarget(cleanAmount(e.target.value))} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="goal-date">Target date (optional)</label>
          <input id="goal-date" type="date" className="input" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field">
          <label>Icon</label>
          <div className="icon-pick">
            {Object.entries(GOAL_ICONS).map(([k, I]) => (
              <button key={k} type="button" className={icon === k ? 'on' : ''} onClick={() => setIcon(k)} aria-label={k} aria-pressed={icon === k}>
                <I size={19} />
                <Tick />
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Colour</label>
          <div className="color-pick">
            {GOAL_COLORS.map((c) => (
              <button key={c} type="button" className={color === c ? 'on' : ''} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`} aria-pressed={color === c}>
                <Tick />
              </button>
            ))}
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          {goal && (
            <button type="button" className={`btn btn-danger ${confirm ? 'confirm' : ''}`} onClick={del} disabled={busy}>
              <Trash2 size={17} /> {confirm ? 'Tap to confirm' : 'Delete'}
              <Tick />
            </button>
          )}
          <button type="submit" className="btn-primary-lg grow" disabled={busy}>
            {busy ? <Loader2 className="spin" size={20} /> : goal ? 'Save changes' : 'Create goal'}
            <Tick />
          </button>
        </div>
      </form>
    </Sheet>
  )
}

function MoneySheet({ goal, onClose }) {
  const { save } = useData()
  const [amount, setAmount] = useState('')
  const [withdraw, setWithdraw] = useState(false)
  const [busy, setBusy] = useState(false)
  const locked = useRef(false) // one tap = one save (see AddTx)
  const [error, setError] = useState('')
  useEffect(() => {
    locked.current = false
    setAmount('')
    setWithdraw(false)
    setError('')
  }, [goal])
  const submit = async (e) => {
    e.preventDefault()
    const n = parseAmount(amount)
    if (!(n > 0)) return setError('Enter an amount')
    if (withdraw && n > goal.saved) return setError(`You have ${money(goal.saved)} in this goal`)
    if (locked.current) return
    locked.current = true
    setBusy(true)
    try {
      await save('goal_contributions', { goal_id: goal.id, amount: withdraw ? -n : n, added_on: todayISO() })
      const reached = !withdraw && goal.saved + n >= goal.target && goal.saved < goal.target
      if (reached) sounds.income()
      else sounds.success()
      toast.success(reached ? `${goal.name} reached! 🎉` : withdraw ? `Took ${money(n)} out of ${goal.name}` : `Added ${money(n)} to ${goal.name}`)
      onClose()
    } catch (err) {
      locked.current = false
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={!!goal} onClose={onClose} title={goal ? goal.name : ''}>
      {goal && (
        <form className="entry-form" onSubmit={submit}>
          <div className="seg-chips">
            <button type="button" className={`chip ${!withdraw ? 'on' : ''}`} onClick={() => setWithdraw(false)}>
              <Plus size={15} /> Add money
              <Tick />
            </button>
            <button type="button" className={`chip ${withdraw ? 'on' : ''}`} onClick={() => setWithdraw(true)}>
              <Minus size={15} /> Take out
              <Tick />
            </button>
          </div>
          <div className="login-field">
            <span className="muted">{getCurrency()}</span>
            <input aria-label="Amount" inputMode="decimal" placeholder="0" value={formatAmount(amount)} onChange={(e) => setAmount(cleanAmount(e.target.value))} autoFocus />
          </div>
          <p className="hint">
            Saved so far {money(goal.saved)} of {money(goal.target)} · {money(goal.toGo)} to go
          </p>
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn-primary-lg" disabled={busy}>
            {busy ? <Loader2 className="spin" size={20} /> : withdraw ? 'Take out' : 'Add to goal'}
            <Tick />
          </button>
        </form>
      )}
    </Sheet>
  )
}

export default function Goals() {
  const { goals, goal_contributions, features, busy } = useData()
  const [edit, setEdit] = useState({ open: false, goal: null })
  const [adding, setAdding] = useState(null)
  const s = useMemo(() => goalStats(goals, goal_contributions), [goals, goal_contributions])

  if (!features.goals && !busy)
    return (
      <Screen variant="soft">
        <TopBar left={<BackBtn />} title="Savings Goals" />
        <section className="card">
          <Empty icon={Target} title="One-time update needed" text="Savings goals need a small database update. Run the redesign SQL in Supabase (see the guide from the app owner), then pull down to refresh." />
        </section>
      </Screen>
    )

  return (
    <Screen variant="soft" className="pg-wide">
      <TopBar left={<BackBtn />} title="Savings Goals" right={<RoundBtn icon={Plus} label="New goal" onClick={() => setEdit({ open: true, goal: null })} />} />
      <div className="goals-head">
      <div className="ring-wrap">
        <Ring pct={s.pct} />
        <div className="ring-center">
          <small className="muted">Total saved</small>
          <Money value={s.saved} count decimals={false} className="money-lg" />
          <small className="muted">of {money(s.target)}</small>
        </div>
      </div>
      <div className="stat-tiles">
        <div className="stat-tile">
          <strong>{s.active}</strong>
          <small>Active goals</small>
        </div>
        <div className="stat-tile">
          <strong>{Math.round(s.pct * 100)}%</strong>
          <small>Overall</small>
        </div>
        <div className="stat-tile">
          <strong className={s.thisMonth >= 0 ? 'pos' : 'neg'}>{s.thisMonth >= 0 ? '+' : '−'}{money(Math.abs(s.thisMonth), { compact: true })}</strong>
          <small>This month</small>
        </div>
      </div>
      </div>
      {s.list.length ? (
        <div className="goal-list">
          <AnimatePresence initial={false}>
            {s.list.map((g, i) => (
              <motion.div key={g.id} className="goal-card" layout {...rise(i)}>
                <div className="goal-head">
                  <IconTile Icon={GOAL_ICONS[g.icon] || Target} />
                  <span className="grow">
                    <strong>{g.name}</strong>
                    <small className="muted">{g.target_date ? `Target · ${new Date(g.target_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : 'No target date'}</small>
                  </span>
                  <span className="goal-pct" style={{ color: g.color }}>
                    {Math.round(g.pct * 100)}%
                  </span>
                </div>
                <Bar value={g.pct} color={g.color} />
                <div className="goal-foot">
                  <span>
                    <strong>{money(g.saved)}</strong> saved
                  </span>
                  <span className="muted">{g.toGo ? `${money(g.toGo)} to go` : 'Goal reached 🎉'}</span>
                </div>
                <div className="goal-actions">
                  <button type="button" className="btn btn-ghost small" onClick={() => setAdding(g)}>
                    <Plus size={15} /> Add money
                    <Tick />
                  </button>
                  <button type="button" className="icon-btn small" aria-label={`Edit ${g.name}`} onClick={() => setEdit({ open: true, goal: g })}>
                    <Pencil size={16} />
                    <Tick />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <section className="card">
          <Empty icon={Target} title="No goals yet" text="Saving for something? Create a goal and watch it fill up." />
        </section>
      )}
      <PrimaryBtn type="button" onClick={() => setEdit({ open: true, goal: null })}>
        <Plus size={19} /> Create New Goal
      </PrimaryBtn>
      <GoalSheet open={edit.open} goal={edit.goal} onClose={() => setEdit({ open: false, goal: null })} />
      <MoneySheet goal={adding} onClose={() => setAdding(null)} />
    </Screen>
  )
}
