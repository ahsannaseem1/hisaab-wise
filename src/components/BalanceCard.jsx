import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, HandCoins, Plus } from 'lucide-react'
import { useData } from '../context/DataContext'
import { monthLabel } from '../lib/format'
import { haptic } from '../lib/haptics'
import AnimatedNumber from './AnimatedNumber'
import { useEntrySheet } from './EntrySheet'
import Tick from './Tick'

const slide = {
  enter: (d) => ({ x: d > 0 ? '108%' : '-108%', opacity: 0.4, scale: 0.96 }),
  center: { x: 0, opacity: 1, scale: 1 },
  exit: (d) => ({ x: d > 0 ? '-108%' : '108%', opacity: 0.4, scale: 0.96 }),
}

/** Month summary card. Drag it sideways – it follows your finger and springs to the next month. */
export default function BalanceCard() {
  const { summary, month, monthDir, stepMonth, isCurrentMonth, deductLoans } = useData()
  const { open } = useEntrySheet()
  const used = summary.income ? Math.min(1, (summary.spent + (deductLoans ? summary.loansPaid : 0)) / summary.income) : 0

  const onDragEnd = (_, { offset, velocity }) => {
    const dir = offset.x < -70 || velocity.x < -500 ? 1 : offset.x > 70 || velocity.x > 500 ? -1 : 0
    if (dir && stepMonth(dir)) haptic()
  }

  return (
    <div className="pager">
      <AnimatePresence initial={false} custom={monthDir} mode="popLayout">
        <motion.section
          key={month}
          className="balance"
          custom={monthDir}
          variants={slide}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: 'spring', stiffness: 360, damping: 36, mass: 0.9 }}
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={isCurrentMonth ? { left: 0.08, right: 0.55 } : 0.55}
          dragMomentum={false}
          onDragEnd={onDragEnd}
          whileDrag={{ scale: 0.985 }}
        >
          <div className="balance-shine" aria-hidden="true" />
          <div className="balance-top">
            <span className="balance-label">Balance · {monthLabel(month, 'name')}</span>
            <span className="balance-hint" aria-hidden="true">
              <ChevronLeft size={14} />
              {!isCurrentMonth && <ChevronRight size={14} />}
            </span>
          </div>
          <div className="balance-value">
            <AnimatedNumber value={summary.balance} />
          </div>
          <div className="balance-bar" role="progressbar" aria-valuenow={Math.round(used * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Income used">
            <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: used }} transition={{ type: 'spring', stiffness: 120, damping: 22, delay: 0.1 }} />
          </div>
          {summary.income ? (
            <p className="balance-sub">{Math.round(used * 100)}% of income used</p>
          ) : (
            <button className="balance-cta" onClick={() => open('incomes')}>
              <Plus size={15} /> Add this month's income
              <Tick />
            </button>
          )}
          <div className="balance-stats">
            <button className="bstat" onClick={() => open('incomes')}>
              <span className="bstat-icon in">
                <ArrowDownLeft size={14} />
              </span>
              <small>Income</small>
              <strong>
                <AnimatedNumber value={summary.income} />
              </strong>
              <Tick />
            </button>
            <div className="bstat">
              <span className="bstat-icon out">
                <ArrowUpRight size={14} />
              </span>
              <small>Spent</small>
              <strong>
                <AnimatedNumber value={summary.spent} />
              </strong>
            </div>
            <div className="bstat">
              <span className="bstat-icon loan">
                <HandCoins size={14} />
              </span>
              <small>Loans paid</small>
              <strong>
                <AnimatedNumber value={summary.loansPaid} />
              </strong>
            </div>
          </div>
        </motion.section>
      </AnimatePresence>
    </div>
  )
}
