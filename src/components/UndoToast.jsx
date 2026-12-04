import { AnimatePresence, motion } from 'framer-motion'
import { Trash2 } from 'lucide-react'
import { useData } from '../context/DataContext'
import Tick from './Tick'

/** "Transaction deleted · Undo" – the real delete only happens when this closes (5 s). */
export default function UndoToast() {
  const { undo, undoDelete } = useData()
  return (
    <AnimatePresence>
      {undo && (
        <motion.div key={undo.id} className="undo-toast" role="status" initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.96 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
          <Trash2 size={18} className="muted" />
          <span className="grow">
            <strong>Transaction deleted</strong> · {undo.title}
          </span>
          <button type="button" onClick={() => undoDelete(undo.id)}>
            Undo
            <Tick />
          </button>
          <motion.span className="undo-bar" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 5, ease: 'linear' }} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
