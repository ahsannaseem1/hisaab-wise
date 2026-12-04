import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Clock, HandCoins, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { dayLabel, money, monthLabel } from '../lib/format'
import { sumAmt } from '../lib/insights'
import { sounds } from '../lib/sound'
import { InkCard } from '../ui/InkCard'
import Money from '../ui/Money'
import { BackBtn, Chips, Empty, RoundBtn, Screen, TopBar } from '../ui/kit'

export default function Loans() {
  const { loans, save, busy } = useData()
  const navigate = useNavigate()
  const [filter, setFilter] = useState('all')
  const pending = loans.filter((l) => l.status === 'pending')
  const paid = loans.filter((l) => l.status === 'paid')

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
      sounds.success()
      toast.success(`${l.title} marked ${status}`)
    } catch (e) {
      toast.error(e.message)
    }
  }

  return (
    <Screen variant="sky" className="pg-mid">
      <TopBar left={<BackBtn />} title="Loans" right={<RoundBtn icon={Plus} label="Add loan payment" onClick={() => navigate('/add?type=loans')} className="glass" />} />
      <InkCard
        icon={HandCoins}
        label="Loan payments"
        value={sumAmt(pending)}
        pill={pending.length ? `${pending.length} still to pay` : 'Everything is paid'}
        pillTone={pending.length ? 'neg' : 'pos'}
        tiles={[
          { icon: Clock, label: 'Pending', value: sumAmt(pending), tone: 'expense', onClick: () => setFilter('pending') },
          { icon: CheckCircle2, label: 'Paid', value: sumAmt(paid), tone: 'income', onClick: () => setFilter('paid') },
        ]}
      />
      <Chips
        items={[
          { value: 'all', label: 'All' },
          { value: 'pending', label: 'Pending' },
          { value: 'paid', label: 'Paid' },
        ]}
        value={filter}
        onChange={setFilter}
        label="Filter loans"
      />
      {busy ? (
        <div className="card rows-skeleton">
          {[0, 1, 2].map((i) => (
            <span key={i} className="bone row-bone" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <section className="card">
          <Empty icon={HandCoins} title={`No loans ${filter !== 'all' ? `marked ${filter}` : 'yet'}`} text="Track instalments and money you owe." />
        </section>
      ) : (
        groups.map(([m, rows]) => (
          <section key={m} className="card list-card">
            <div className="day-head">
              <span>{monthLabel(m)}</span>
              <span className="tabular">{money(sumAmt(rows))}</span>
            </div>
            <ul className="tx-list">
              <AnimatePresence initial={false}>
                {rows.map((l) => (
                  <motion.li key={l.id} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}>
                    <div className="tx-row as-div">
                      <button type="button" className="row-hit" aria-label={`Open ${l.title}`} onClick={() => navigate(`/t/loans/${l.id}`)} />
                      <span className={`icon-tile ${l.status === 'paid' ? 'tone-pos' : 'tone-warn'}`} style={{ width: 44, height: 44 }}>
                        {l.status === 'paid' ? <CheckCircle2 size={19} /> : <Clock size={19} />}
                      </span>
                      <span className="tx-main">
                        <span className="tx-title">{l.title}</span>
                        <span className="tx-sub">{[l.payment_method, dayLabel(l.due_on)].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="loan-side">
                        <Money value={l.amount} className="tx-amount" />
                        <motion.button whileTap={{ scale: 0.9 }} type="button" className={`status-chip ${l.status}`} onClick={() => flip(l)} title="Tap to switch paid / pending">
                          {l.status === 'paid' ? 'Paid' : 'Pending'}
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
    </Screen>
  )
}
