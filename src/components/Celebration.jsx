import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { money } from '../lib/format'
import { haptic } from '../lib/haptics'
import { sounds } from '../lib/sound'


const CONFETTI = ['#6d5dfc', '#c04bd8', '#1baf7a', '#eda100', '#2a78d6', '#eb6834']
const rand = (a, b) => a + Math.random() * (b - a)

function burst(kind) {
  if (kind === 'income') {
    const coins = Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2 + rand(-0.2, 0.2)
      const dist = rand(110, 170)
      return { id: `c${i}`, coin: true, x: Math.cos(angle) * dist, y: Math.sin(angle) * dist * 0.8 - 30, r: rand(-200, 200), d: rand(0, 0.08) }
    })
    const confetti = Array.from({ length: 16 }, (_, i) => ({ id: `f${i}`, color: CONFETTI[i % CONFETTI.length], x: rand(-170, 170), y: rand(-190, 60), r: rand(-540, 540), d: rand(0, 0.12), w: rand(6, 10), h: rand(10, 16) }))
    return [...coins, ...confetti]
  }
  // expense: banknotes flying out up-right
  return Array.from({ length: 7 }, (_, i) => ({ id: `b${i}`, bill: true, x: rand(90, 190), y: rand(-230, -120), r: rand(15, 55), d: i * 0.035 }))
}

/** Full-screen, tap-through celebration when income or an expense is added. */
export default function Celebration() {
  const [shot, setShot] = useState(null)
  const reduce = useReducedMotion()
  const timer = useRef(null)

  useEffect(() => {
    const on = (e) => {
      const { kind, amount } = e.detail
      clearTimeout(timer.current)
      setShot({ key: Date.now(), kind, amount, parts: reduce ? [] : burst(kind) })
      if (kind === 'income') {
        sounds.income()
        haptic([12, 70, 18]) // double pulse (Android; on iPhone the Save tap already ticked)
      } else {
        sounds.expense()
        haptic(22)
      }
      timer.current = setTimeout(() => setShot(null), 1250)
    }
    window.addEventListener('hw:celebrate', on)
    return () => {
      window.removeEventListener('hw:celebrate', on)
      clearTimeout(timer.current)
    }
  }, [reduce])

  return createPortal(
    <AnimatePresence>
      {shot && (
        <motion.div key={shot.key} className={`celebrate ${shot.kind}`} aria-live="polite" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
          <div className="celebrate-center">
            {shot.parts.map((p) => (
              <motion.span
                key={p.id}
                className={p.coin ? 'coin' : p.bill ? 'bill' : 'confetti'}
                style={p.color ? { background: p.color, width: p.w, height: p.h } : undefined}
                initial={{ x: 0, y: 0, rotate: 0, scale: 0.3, opacity: 1 }}
                animate={{ x: p.x, y: [0, p.y, p.y + (p.bill ? -40 : 120)], rotate: p.r, scale: 1, opacity: [1, 1, 0] }}
                transition={{ duration: p.bill ? 0.8 : 1.05, delay: p.d, ease: [0.2, 0.7, 0.3, 1], times: [0, 0.55, 1] }}
              >
                {p.coin ? '₨' : p.bill ? 'Rs' : null}
              </motion.span>
            ))}
            {shot.kind === 'expense' && !reduce && <motion.span className="celebrate-ring" initial={{ scale: 0.4, opacity: 0.7 }} animate={{ scale: 2.2, opacity: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }} />}
            <motion.div className="celebrate-badge" initial={{ scale: 0.2, opacity: 0, rotate: shot.kind === 'income' ? -20 : 20 }} animate={{ scale: [0.2, 1.15, 1], opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }}>
              {shot.kind === 'income' ? (
                <svg viewBox="0 0 52 52" width="44" height="44" aria-hidden="true">
                  <motion.path d="M14 27 L22 35 L38 18" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.12, duration: 0.35, ease: 'easeOut' }} />
                </svg>
              ) : (
                <motion.span initial={{ x: -8, y: 8 }} animate={{ x: 0, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} style={{ display: 'grid' }}>
                  <ArrowUpRight size={40} strokeWidth={2.8} color="#fff" />
                </motion.span>
              )}
            </motion.div>
            <motion.div className="celebrate-amount" initial={{ y: 18, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16, delay: 0.08 }}>
              {shot.kind === 'income' ? '+' : '−'}
              {money(shot.amount)}
              <small>{shot.kind === 'income' ? 'Income added' : 'Expense added'}</small>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
