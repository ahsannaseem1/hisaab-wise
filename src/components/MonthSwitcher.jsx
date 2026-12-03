import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useData } from '../context/DataContext'
import { monthKey, monthLabel, shiftMonth } from '../lib/format'
import { haptic } from '../lib/haptics'
import useSwipe from './useSwipe'
import Tick from './Tick'

/** "‹ December 2026 ›" – stops at the current month (no future). Swipeable. */
export default function MonthSwitcher() {
  const { month, setMonth, monthDir: dir, isCurrentMonth } = useData()
  const go = (d) => setMonth(shiftMonth(month, d))
  const swipe = useSwipe({ onLeft: () => go(1) && haptic(), onRight: () => go(-1) && haptic() })

  return (
    <div className="month-switcher" {...swipe}>
      <motion.button whileTap={{ scale: 0.82 }} className="icon-btn" onClick={() => go(-1)} aria-label="Previous month">
        <ChevronLeft size={20} />
        <Tick />
      </motion.button>
      <label className="month-label">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.span key={month} initial={{ x: dir * 36, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -dir * 36, opacity: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 40 }}>
            {monthLabel(month)}
          </motion.span>
        </AnimatePresence>
        <input type="month" className="month-input" value={month} max={monthKey()} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Pick a month" />
      </label>
      <motion.button whileTap={{ scale: 0.82 }} className="icon-btn" onClick={() => go(1)} disabled={isCurrentMonth} aria-label="Next month">
        <ChevronRight size={20} />
        <Tick />
      </motion.button>
      <AnimatePresence>
        {!isCurrentMonth && (
          <motion.button initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="chip chip-ghost" onClick={() => setMonth(monthKey())}>
            <CalendarDays size={14} /> Today
            <Tick />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
