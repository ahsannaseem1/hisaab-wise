import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'framer-motion'
import { CloudOff, Landmark, Trash2, TrendingUp } from 'lucide-react'
import { createContext, memo, useContext, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../context/DataContext'
import { haptic } from '../lib/haptics'
import { whenLabel } from '../lib/insights'
import Money from '../ui/Money'
import { IconTile } from '../ui/kit'
import Tick from './Tick'

const BTN = 88 // width of the revealed Delete button

// Only one row open at a time (like Mail / WhatsApp on iPhone).
const SwipeCtx = createContext({ open: null, setOpen: () => {} })
export function SwipeGroup({ children }) {
  const [open, setOpen] = useState(null)
  useEffect(() => {
    if (!open) return
    // tapping anywhere else closes the open row
    const close = (e) => !e.target.closest?.(`[data-swipe="${CSS.escape(open)}"]`) && setOpen(null)
    document.addEventListener('pointerdown', close, true)
    return () => document.removeEventListener('pointerdown', close, true)
  }, [open])
  return <SwipeCtx.Provider value={{ open, setOpen }}>{children}</SwipeCtx.Provider>
}

/** One transaction: icon · title · when · method · signed amount. Tap → Details. Swipe left → Delete. */
function TxRow({ row, cat, sub, showTime = true, index = 0, swipe = true }) {
  const navigate = useNavigate()
  const { softRemove } = useData()
  const { open, setOpen } = useContext(SwipeCtx)
  const key = `${row._type}:${row.id}`
  const x = useMotionValue(0)
  const wrap = useRef(null)
  const dragged = useRef(false)
  const [armed, setArmed] = useState(false)
  const income = row._type === 'incomes'
  const loan = row._type === 'loans'
  const meta = sub ?? [row.note, row.payment_method, whenLabel(row, { time: showTime })].filter(Boolean).join(' · ')
  const btnW = useTransform(x, (v) => Math.max(0, -v - 4)) // grows from nothing as the row slides
  const btnO = useTransform(x, [0, -24], [0, 1])

  // another row opened (or tap elsewhere) → close this one
  useEffect(() => {
    if (open !== key && x.get() !== 0) animate(x, 0, { type: 'spring', stiffness: 500, damping: 40 })
  }, [open, key, x])

  // haptic tick at the point where letting go will delete
  useMotionValueEvent(x, 'change', (v) => {
    const w = wrap.current?.offsetWidth || 360
    const now = -v > w * 0.6
    if (now !== armed) {
      setArmed(now)
      if (now) haptic(12)
    }
  })

  const del = () => {
    setOpen(null)
    softRemove(row._type, row)
  }
  const onDragEnd = (_, info) => {
    const w = wrap.current?.offsetWidth || 360
    const v = x.get()
    if (-v > w * 0.6 || (info.velocity.x < -1400 && -v > BTN)) {
      animate(x, -w, { duration: 0.18 })
      setTimeout(del, 160)
    } else if (-v > BTN * 0.3) {
      animate(x, -BTN, { type: 'spring', stiffness: 500, damping: 38 })
      setOpen(key)
    } else {
      animate(x, 0, { type: 'spring', stiffness: 500, damping: 38 })
      if (open === key) setOpen(null)
    }
    setTimeout(() => (dragged.current = false), 50)
  }

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.25 } }}
      transition={{ delay: Math.min(index, 10) * 0.035, type: 'spring', stiffness: 300, damping: 30 }}
      className="swipe-li"
    >
      <div className="swipe" ref={wrap} data-swipe={key}>
        {swipe && (
          <motion.button type="button" className={`swipe-del ${armed ? 'armed' : ''}`} style={{ width: btnW, opacity: btnO }} onClick={del} tabIndex={-1} aria-hidden="true">
            <Trash2 size={19} />
            <span>Delete</span>
          </motion.button>
        )}
        <motion.div
          className="swipe-row"
          style={{ x }}
          drag={swipe ? 'x' : false}
          dragDirectionLock
          dragConstraints={{ left: -(wrap.current?.offsetWidth || 400), right: 0 }}
          dragElastic={{ left: 0.05, right: 0 }}
          dragMomentum={false}
          onDragStart={() => (dragged.current = true)}
          onDragEnd={onDragEnd}
        >
          <button
            type="button"
            className="tx-row"
            onClick={(e) => {
              if (dragged.current) return e.preventDefault()
              if (open === key) return setOpen(null) // an open row: tap closes it
              navigate(`/t/${row._type}/${row.id}`)
            }}
          >
            <motion.span layoutId={`tx-icon-${key}`} className="tx-icon-wrap">
              {income ? <IconTile Icon={TrendingUp} tone="pos" /> : loan ? <IconTile Icon={Landmark} /> : <IconTile icon={cat?.icon} />}
            </motion.span>
            <span className="tx-main">
              <span className="tx-title">{row.title}</span>
              <span className="tx-sub">
                {meta}
                {row._pending && (
                  <span className="pending-tag">
                    <CloudOff size={11} /> Not synced
                  </span>
                )}
              </span>
            </span>
            <Money value={row.amount} sign={income ? '+' : '-'} className={`tx-amount ${income ? 'pos' : ''}`} />
            <Tick />
          </button>
        </motion.div>
      </div>
      {/* keyboard & screen readers: a real Delete action for every row */}
      {swipe && (
        <button type="button" className="sr-action" onClick={del}>
          Delete {row.title}
        </button>
      )}
    </motion.li>
  )
}

export default memo(TxRow, (a, b) => a.row === b.row && a.cat === b.cat && a.sub === b.sub && a.showTime === b.showTime && a.index === b.index)
