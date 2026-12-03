import { animate, useMotionValue, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { getCurrency } from '../lib/format'
import { readPref } from '../lib/storage'

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** Split an amount into display parts: "Rs" "7,540" ".90" */
export function moneyParts(n, { decimals = true } = {}) {
  const v = Number(n) || 0
  const abs = Math.abs(v)
  const whole = Math.floor(abs + 1e-9)
  const frac = Math.round((abs - whole) * 100)
  return { neg: v < 0, cur: getCurrency(), whole: nf.format(whole), frac: decimals ? `.${String(frac).padStart(2, '0')}` : '' }
}

export const HIDE_KEY = 'pl:hideAmounts'
export const amountsHidden = () => readPref(HIDE_KEY, false) === true

/** Hide-amounts toggle (eye on the balance card) re-renders every <Money>. */
export function useHidden() {
  const [hidden, setHidden] = useState(amountsHidden)
  useEffect(() => {
    const on = () => setHidden(amountsHidden())
    window.addEventListener('hw:hide-amounts', on)
    window.addEventListener('hw:prefs', on)
    return () => {
      window.removeEventListener('hw:hide-amounts', on)
      window.removeEventListener('hw:prefs', on)
    }
  }, [])
  return hidden
}

/**
 * An amount in the design's style: bold rupees, lighter grey decimals.
 * sign: 'auto' (− for negatives) | '+' | '-' (forced) | 'none'
 * count: animate from 0 / previous value (numbers count up when shown).
 */
export default function Money({ value, sign = 'auto', decimals = true, count = false, className = '', hideable = true, curClass = '' }) {
  const hidden = useHidden() && hideable
  const reduce = useReducedMotion()
  const mv = useMotionValue(count && !reduce ? 0 : value)
  const [shown, setShown] = useState(count && !reduce ? 0 : value)
  const first = useRef(true)
  useEffect(() => {
    if (!count || reduce) {
      setShown(value)
      return
    }
    const c = animate(mv, value, { duration: first.current ? 0.9 : 0.5, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setShown(v), onComplete: () => setShown(value) })
    first.current = false
    return () => c.stop()
  }, [value, count, reduce, mv])

  const p = moneyParts(shown, { decimals })
  const s = sign === '+' ? '+' : sign === '-' ? '−' : sign === 'none' ? '' : p.neg || value < 0 ? '−' : ''
  if (hidden)
    return (
      <span className={`money ${className}`} aria-label="Amount hidden">
        {s}
        <span className={`money-cur ${curClass}`}>{p.cur}</span> ••••
      </span>
    )
  return (
    <span className={`money tabular ${className}`}>
      {s}
      <span className={`money-cur ${curClass}`}>{p.cur}</span> <span className="money-whole">{p.whole}</span>
      {p.frac && <span className="money-frac">{p.frac}</span>}
    </span>
  )
}
