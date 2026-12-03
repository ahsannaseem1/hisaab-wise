import { AnimatePresence, motion } from 'framer-motion'
import { HandCoins, Plus, ReceiptText, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useEntrySheet } from './EntrySheet'
import Tick from './Tick'

const ACTIONS = [
  { type: 'expenses', label: 'Expense', Icon: ReceiptText, tone: 'out' },
  { type: 'incomes', label: 'Income', Icon: TrendingUp, tone: 'in' },
  { type: 'loans', label: 'Loan', Icon: HandCoins, tone: 'loan' },
]

/** Raised "+" in the middle of the tab bar → springs open Expense / Income / Loan. */
export default function AddMenu() {
  const [open, setOpen] = useState(false)
  const { open: openSheet } = useEntrySheet()

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const pick = (type) => {
    setOpen(false)
    openSheet(type)
  }

  return (
    <>
      <motion.button className={`tab-add ${open ? 'open' : ''}`} onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close add menu' : 'Add entry'} aria-expanded={open} whileTap={{ scale: 0.88 }}>
        <motion.span animate={{ rotate: open ? 135 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }} style={{ display: 'grid' }}>
          <Plus size={26} strokeWidth={2.6} />
        </motion.span>
        <Tick />
      </motion.button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div className="addmenu-backdrop" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
              <div className="addmenu" role="menu" aria-label="Add">
                {ACTIONS.map(({ type, label, Icon, tone }, i) => (
                  <motion.button
                    key={type}
                    role="menuitem"
                    className="addmenu-item"
                    onClick={() => pick(type)}
                    initial={{ opacity: 0, y: 30, scale: 0.6 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 520, damping: 28, delay: i * 0.045 } }}
                    exit={{ opacity: 0, y: 24, scale: 0.7, transition: { duration: 0.14, delay: (2 - i) * 0.03 } }}
                    whileTap={{ scale: 0.92 }}
                  >
                    <span className={`addmenu-icon ${tone}`}>
                      <Icon size={22} />
                    </span>
                    <span>{label}</span>
                    <Tick />
                  </motion.button>
                ))}
              </div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
