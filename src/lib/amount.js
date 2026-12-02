// Amount typing rules: digits, one decimal point, at most 2 decimals, max 12 whole digits
// (the database holds numeric(14,2)), shown with thousands commas while typing.

const MAX_WHOLE = 12

/** Clean whatever was typed/pasted into a canonical "1234.5" string ('' when empty). */
export function cleanAmount(input) {
  let s = String(input ?? '').replace(/[^\d.]/g, '') // drops commas, spaces, letters, minus
  const dot = s.indexOf('.')
  if (dot !== -1) s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '') // one decimal point
  let [whole, frac] = s.split('.')
  whole = whole.replace(/^0+(?=\d)/, '').slice(0, MAX_WHOLE) // no leading zeros
  if (frac !== undefined) return `${whole || '0'}.${frac.slice(0, 2)}`
  return whole
}

/** "1234567.5" → "1,234,567.5" (keeps a trailing "." while typing). */
export function formatAmount(clean) {
  if (!clean) return ''
  const [whole, frac] = clean.split('.')
  const w = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return frac !== undefined ? `${w}.${frac}` : w
}

/** Where the caret should go after reformatting: same number of digits/dots before it. */
export function caretAfterFormat(formatted, significantBefore) {
  if (significantBefore <= 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i++) {
    if (/[\d.]/.test(formatted[i])) seen++
    if (seen === significantBefore) return i + 1
  }
  return formatted.length
}
