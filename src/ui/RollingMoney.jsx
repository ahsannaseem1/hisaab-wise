import { useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { moneyParts, useHidden } from './Money'

const DIGITS = '0123456789'.split('')

/** One digit as a vertical strip 0–9 that rolls to the right number (an odometer wheel). */
function Wheel({ d }) {
  return (
    <span className="roll-col" aria-hidden="true">
      {/* invisible copy of the current digit: gives the wheel that digit's own width (this font's
          digits aren't all the same width) */}
      <span className="roll-size">{d}</span>
      <span className="roll-strip" style={{ transform: `translateY(${-d * 10}%)` }}>
        {DIGITS.map((n) => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </span>
  )
}

/** Characters keyed from the right, so 9,999 → 10,000 keeps the units wheel in place. */
function Rolling({ text }) {
  const chars = text.split('')
  return chars.map((c, i) => {
    const key = chars.length - i
    return /\d/.test(c) ? (
      <Wheel key={key} d={Number(c)} />
    ) : (
      <span key={`s${key}`} className="roll-sep">
        {c}
      </span>
    )
  })
}

/**
 * A big amount whose digits roll like an odometer when the value changes (e.g. switching month on
 * the balance card). Same look as <Money> (bold whole, light decimals); screen readers get the plain
 * amount. Reduced Motion: digits change without rolling.
 */
export default function RollingMoney({ value, from, className = '' }) {
  const hidden = useHidden()
  const reduce = useReducedMotion()
  // a freshly shown card (new month) starts at the previous amount and rolls to its own
  const [shown, setShown] = useState(from ?? value)
  useEffect(() => {
    if (shown === value) return
    let r2
    const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => setShown(value)))) // after first paint, so it transitions
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
    }
  }, [value, shown])
  const p = moneyParts(shown)
  const sign = shown < 0 ? '−' : ''
  if (hidden)
    return (
      <span className={`money ${className}`} aria-label="Amount hidden">
        <span className="money-cur">{p.cur}</span> ••••
      </span>
    )
  return (
    <span className={`money tabular rolling ${reduce ? 'no-roll' : ''} ${className}`} aria-label={`${value < 0 ? '−' : ''}${moneyParts(value).cur} ${moneyParts(value).whole}${moneyParts(value).frac}`}>
      <span aria-hidden="true">{sign}</span>
      <span className="money-cur" aria-hidden="true">{p.cur}</span>{' '}
      <span className="money-whole" aria-hidden="true">
        <Rolling text={p.whole} />
      </span>
      {p.frac && (
        <span className="money-frac" aria-hidden="true">
          <Rolling text={p.frac} />
        </span>
      )}
    </span>
  )
}
