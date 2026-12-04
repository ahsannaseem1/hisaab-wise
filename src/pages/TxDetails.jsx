import { motion } from 'framer-motion'
import { CheckCircle2, Clock, Landmark, Loader2, Pencil, Share2, Trash2, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { money, monthLabel, shiftMonth } from '../lib/format'
import { sumAmt, txRef, whenLabel } from '../lib/insights'
import { sounds } from '../lib/sound'
import Money from '../ui/Money'
import Orb from '../ui/Orb'
import { BackBtn, Empty, IconTile, PrimaryBtn, RoundBtn, Screen, TopBar } from '../ui/kit'

/** One-line Hisaab AI note about this transaction's category / type. */
function insightFor(row, type, data) {
  const { expenses, incomes, loans, categories } = data
  const m = row.month
  const pm = shiftMonth(m, -1)
  if (type === 'expenses') {
    const cat = categories.find((c) => c.id === row.category_id)
    const now = sumAmt(expenses.filter((e) => e.month === m && e.category_id === row.category_id))
    const before = sumAmt(expenses.filter((e) => e.month === pm && e.category_id === row.category_id))
    let s = `You've spent ${money(now)} on ${cat?.name || 'this category'} in ${monthLabel(m, 'name')}`
    if (before > 0) {
      const d = (now - before) / before
      s += Math.abs(d) < 0.03 ? `, about the same as ${monthLabel(pm, 'name')}.` : `, ${Math.abs(Math.round(d * 100))}% ${d < 0 ? 'less' : 'more'} than ${monthLabel(pm, 'name')}.`
    } else s += '.'
    if (cat?.budget) {
      const left = cat.budget - now
      s += left >= 0 ? ` ${money(left)} of the budget is left 👍` : ` That's ${money(-left)} over budget.`
    }
    return s
  }
  if (type === 'incomes') {
    const now = sumAmt(incomes.filter((i) => i.month === m))
    const share = now ? Math.round((row.amount / now) * 100) : 100
    return `This is ${share}% of your ${monthLabel(m, 'name')} income (${money(now)} in total).`
  }
  const pending = loans.filter((l) => l.status === 'pending')
  return pending.length ? `You have ${pending.length} unpaid loan payment${pending.length > 1 ? 's' : ''} totalling ${money(sumAmt(pending))}.` : 'All your loan payments are paid. Nice work!'
}

export default function TxDetails() {
  const { type, id } = useParams()
  const data = useData()
  const { categories, softRemove, save } = data
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const row = (data[type] || []).find((r) => r.id === id)

  if (!row)
    return (
      <Screen variant="soft">
        <TopBar left={<BackBtn />} title="Details" />
        <Empty icon={Clock} title={data.loading ? 'Loading…' : 'Not found'} text={data.loading ? '' : 'This transaction may have been deleted.'} />
      </Screen>
    )

  const income = type === 'incomes'
  const cat = (income ? data.incomeCategories || [] : categories).find((c) => c.id === row.category_id)
  const loan = type === 'loans'
  const label = income ? 'Income' : loan ? 'Loan' : 'Expense'

  const share = async () => {
    const text = `${row.title}: ${income ? '+' : '−'}${money(row.amount)} · ${whenLabel(row, { time: false })}${row.payment_method ? ` · ${row.payment_method}` : ''} (${txRef(row)})`
    try {
      if (navigator.share) await navigator.share({ title: 'Hisaab Wise', text })
      else {
        await navigator.clipboard.writeText(text)
        toast.success('Copied to clipboard')
      }
    } catch {
      /* cancelled */
    }
  }
  const del = async () => {
    if (!confirm) return setConfirm(true)
    sounds.remove()
    softRemove(type, row) // Undo for 5 s, then it's deleted for real
    navigate(-1)
  }
  const flipLoan = async () => {
    try {
      await save('loans', { id: row.id, status: row.status === 'paid' ? 'pending' : 'paid', due_on: row.due_on })
      sounds.success()
    } catch (e) {
      toast.error(e.message)
    }
  }

  const rows = [
    ['Category', income ? (cat ? `Income · ${cat.name}` : 'Income') : loan ? 'Loan' : cat?.name || '—'],
    ['Date', whenLabel(row)],
    ['Payment', row.payment_method || 'Not set'],
    ['Transaction ID', txRef(row)],
    ...(row.note ? [['Note', row.note]] : []),
  ]

  return (
    <Screen variant="sky" className="pg-narrow details">
      <TopBar left={<BackBtn />} title="Details" right={<RoundBtn icon={Share2} label="Share" onClick={share} className="glass" />} />
      <motion.div className="details-hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <motion.span layoutId={`tx-icon-${type}:${row.id}`} className="tx-icon-wrap">
          {income ? <IconTile Icon={TrendingUp} size={76} className="big" tone="pos" /> : loan ? <IconTile Icon={Landmark} size={76} className="big" /> : <IconTile icon={cat?.icon} size={76} className="big" />}
        </motion.span>
        <h2>{row.title}</h2>
        <p className="muted">{row.note || label}</p>
        <Money value={row.amount} sign={income ? '+' : '-'} className={`money-xxl ${income ? 'pos' : ''}`} />
        {loan ? (
          <button type="button" className={`status-pill ${row.status === 'paid' ? 'ok' : 'warn'}`} onClick={flipLoan}>
            {row.status === 'paid' ? <CheckCircle2 size={15} /> : <Clock size={15} />} {row.status === 'paid' ? 'Paid' : 'Pending · tap when paid'}
            <Tick />
          </button>
        ) : (
          <span className="status-pill ok">
            <CheckCircle2 size={15} /> {row._pending ? 'Saved on this phone' : 'Completed'}
          </span>
        )}
      </motion.div>

      <section className="card info-list">
        {rows.map(([k, v]) => (
          <div key={k} className="info-row">
            <span>{k}</span>
            <strong className={v === 'Not set' ? 'muted' : ''}>{v}</strong>
          </div>
        ))}
      </section>

      <motion.section className="ai-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <span className="ink-sheen" aria-hidden="true" />
        <div className="ai-card-head">
          <Orb size={30} /> <strong>Hisaab AI</strong>
        </div>
        <p>{insightFor(row, type, data)}</p>
      </motion.section>

      <div className="details-actions">
        <motion.button whileTap={{ scale: 0.92 }} type="button" className={`round-danger ${confirm ? 'confirm' : ''}`} onClick={del} disabled={busy} aria-label={confirm ? 'Tap again to delete' : 'Delete'}>
          {busy ? <Loader2 className="spin" size={20} /> : <Trash2 size={20} />}
          {confirm && <span>Delete?</span>}
          <Tick />
        </motion.button>
        <PrimaryBtn type="button" onClick={() => navigate(`/add?edit=${type}:${row.id}`)}>
          <Pencil size={18} /> Edit {loan ? 'loan' : 'transaction'}
        </PrimaryBtn>
      </div>
    </Screen>
  )
}
