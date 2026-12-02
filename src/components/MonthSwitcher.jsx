import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { useData } from '../context/DataContext'
import { haptic } from '../lib/haptics'
import useSwipe from './useSwipe'
import { monthKey, monthLabel, shiftMonth } from '../lib/format'

export default function MonthSwitcher() {
  const { month, setMonth, monthDir: dir } = useData()
  const go = (d) => setMonth(shiftMonth(month, d))
  // Swipe on the header: left = next month, right = previous (with a haptic tick)
  const swipe = useSwipe({ onLeft: () => (haptic(), go(1)), onRight: () => (haptic(), go(-1)) })
  const isCurrent = month === monthKey()

  return (
    <div className="month-switcher" {...swipe}>
      <motion.button whileTap={{ scale: 0.85 }} className="icon-btn" onClick={() => go(-1)} aria-label="Previous month">
        <ChevronLeft size={20} />
      </motion.button>
      <label className="month-label">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.span
            key={month}
            custom={dir}
            initial={{ x: dir * 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -dir * 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
          >
            {monthLabel(month)}
          </motion.span>
        </AnimatePresence>
        <input
          type="month"
          className="month-input"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          aria-label="Pick a month"
        />
      </label>
      <motion.button whileTap={{ scale: 0.85 }} className="icon-btn" onClick={() => go(1)} aria-label="Next month">
        <ChevronRight size={20} />
      </motion.button>
      <AnimatePresence>
        {!isCurrent && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="chip chip-ghost"
            onClick={() => setMonth(monthKey())}
          >
            <CalendarDays size={14} /> Today
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
