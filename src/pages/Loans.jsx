import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Clock, HandCoins, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import AnimatedNumber from '../components/AnimatedNumber'
import { useEntrySheet } from '../components/EntrySheet'
import { ListSkeleton } from '../components/Skeletons'
import { useData } from '../context/DataContext'
import { dayLabel, money, monthLabel } from '../lib/format'
import Tick from '../components/Tick'

export default function Loans() {
  const { loans, save, busy } = useData()
  const { open } = useEntrySheet()
  const [filter, setFilter] = useState('all')

  const pending = loans.filter((l) => l.status === 'pending')
  const paid = loans.filter((l) => l.status === 'paid')
  const sum = (r) => r.reduce((s, l) => s + l.amount, 0)

  const groups = useMemo(() => {
    const rows = filter === 'all' ? loans : loans.filter((l) => l.status === filter)
    const map = new Map()
    for (const l of rows) {
      if (!map.has(l.month)) map.set(l.month, [])
      map.get(l.month).push(l)
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [loans, filter])

  const flip = async (l) => {
    const status = l.status === 'paid' ? 'pending' : 'paid'
    try {
      await save('loans', { id: l.id, status, due_on: l.due_on })
      toast.success(`${l.title} marked ${status}`)
    } catch (e) {
      toast.error(e.message)
    }
  }

  if (busy)
    return (
      <div className="page">
        <div className="page-head">
          <h1 className="page-title">Loans</h1>
        </div>
        <ListSkeleton />
      </div>
    )

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="page-title">Loans</h1>
        <motion.button whileTap={{ scale: 0.95 }} className="btn btn-primary" onClick={() => open('loans')}>
          <Plus size={18} /> Add loan
          <Tick />
        </motion.button>
      </div>

      <div className="stat-grid two">
        <motion.div className="card stat" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <small className="muted status-label pending">
            <Clock size={14} /> Pending
          </small>
          <strong>
            <AnimatedNumber value={sum(pending)} />
          </strong>
          <small className="muted">{pending.length} open</small>
        </motion.div>
        <motion.div className="card stat" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
          <small className="muted status-label paid">
            <CheckCircle2 size={14} /> Paid
          </small>
          <strong>
            <AnimatedNumber value={sum(paid)} />
          </strong>
          <small className="muted">{paid.length} settled</small>
        </motion.div>
      </div>

      <div className="tabs-scroll">
        {['all', 'pending', 'paid'].map((f) => (
          <button key={f} className={`tab-pill ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {filter === f && <motion.span layoutId="loan-tab" className="tab-pill-bg" />}
            <span>{f[0].toUpperCase() + f.slice(1)}</span>
            <Tick />
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <div className="card empty">
          <HandCoins size={40} />
          <p>No loans {filter !== 'all' ? `marked ${filter}` : 'yet'}</p>
          <button className="btn btn-ghost" onClick={() => open('loans')}>
            Add a loan
            <Tick />
          </button>
        </div>
      ) : (
        groups.map(([m, rows]) => (
          <section key={m} className="card list-card">
            <div className="list-summary">
              <strong>{monthLabel(m)}</strong>
              <span className="muted tabular">{money(sum(rows))}</span>
            </div>
            <ul className="entries">
              <AnimatePresence initial={false}>
                {rows.map((l) => (
                  <motion.li key={l.id} layout initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }}>
                    <div className="entry">
                      <button className="entry-hit" onClick={() => open('loans', l)} aria-label={`Edit ${l.title}`} />
                      <span className={`loan-icon ${l.status}`}>{l.status === 'paid' ? <CheckCircle2 size={20} /> : <Clock size={20} />}</span>
                      <span className="entry-main">
                        <span className="entry-title">{l.title}</span>
                        <span className="muted tiny">{dayLabel(l.due_on)}</span>
                      </span>
                      <span className="loan-side">
                        <span className="entry-amount tabular">{money(l.amount)}</span>
                        <motion.button whileTap={{ scale: 0.9 }} className={`status-chip ${l.status}`} onClick={() => flip(l)} title="Tap to toggle">
                          <motion.span key={l.status} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                            {l.status}
                          </motion.span>
                          <Tick />
                        </motion.button>
                      </span>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
