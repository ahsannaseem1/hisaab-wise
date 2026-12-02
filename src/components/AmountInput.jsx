import { useLayoutEffect, useRef, useState } from 'react'
import { caretAfterFormat, cleanAmount, formatAmount } from '../lib/amount'

const MAX_FONT = 52 // px
const MIN_FONT = 24

/**
 * Big amount field: live commas, max 2 decimals, and the text shrinks to fit the width –
 * so nothing is ever cut off. `value` / `onChange` use the clean form ("1234.5").
 */
export default function AmountInput({ value, onChange, currency, autoFocus, id = 'amount', label = 'Amount' }) {
  const wrap = useRef(null)
  const cur = useRef(null)
  const mirror = useRef(null)
  const input = useRef(null)
  const [font, setFont] = useState(MAX_FONT)
  const [width, setWidth] = useState(40)
  const shown = formatAmount(value)

  // Measure the real rendered width of the text (fonts differ per device), then fit it.
  useLayoutEffect(() => {
    const fit = () => {
      if (!wrap.current || !mirror.current) return
      const room = wrap.current.clientWidth - (cur.current?.offsetWidth || 0) - 28
      mirror.current.style.fontSize = `${MAX_FONT}px`
      const natural = mirror.current.offsetWidth
      const size = Math.max(MIN_FONT, Math.min(MAX_FONT, Math.floor((MAX_FONT * room) / Math.max(natural, 1))))
      mirror.current.style.fontSize = `${size}px`
      setFont(size)
      setWidth(Math.ceil(mirror.current.offsetWidth) + 4)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [shown])

  const handle = (e) => {
    const el = e.target
    const before = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[^\d.]/g, '').length
    const clean = cleanAmount(el.value)
    onChange(clean)
    // put the caret back where the user was typing, accounting for added/removed commas
    requestAnimationFrame(() => {
      if (document.activeElement !== input.current) return
      const pos = caretAfterFormat(formatAmount(clean), Math.min(before, clean.length))
      input.current.setSelectionRange(pos, pos)
    })
  }

  return (
    <div className="amount-field" ref={wrap} onClick={() => input.current?.focus()}>
      <span className="amount-cur" ref={cur}>
        {currency}
      </span>
      <input
        ref={input}
        id={id}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="next"
        placeholder="0"
        value={shown}
        onChange={handle}
        autoFocus={autoFocus}
        style={{ fontSize: font, width }}
      />
      <span className="amount-mirror" ref={mirror} aria-hidden="true">
        {shown || '0'}
      </span>
    </div>
  )
}
