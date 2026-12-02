// Format checks shared by forms. Each returns '' when valid, otherwise a short message.

const pad = (n) => String(n).padStart(2, '0')

/** A real calendar date (YYYY-MM-DD) between 2000-01-01 and one year from today. */
export function checkDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return 'Pick a date'
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return "That date doesn't exist"
  const max = new Date()
  max.setFullYear(max.getFullYear() + 1)
  if (iso < '2000-01-01') return 'Pick a date from 2000 onwards'
  if (iso > `${max.getFullYear()}-${pad(max.getMonth() + 1)}-${pad(max.getDate())}`) return "Dates can't be more than a year ahead"
  return ''
}

/** A title/name: not blank, not only symbols, within the length limit. */
export function checkTitle(text, max = 120, what = 'name') {
  const t = String(text || '').trim()
  if (!t) return `Give it a short ${what}`
  if (!/[\p{L}\p{N}]/u.test(t)) return `The ${what} needs at least one letter or number`
  if (t.length > max) return `Keep the ${what} under ${max} characters`
  return ''
}

/** Login username: 2–30 lowercase letters, numbers, dots or underscores (or a full email). */
export function checkUsername(u) {
  const v = String(u || '').trim().toLowerCase()
  if (!v) return 'Enter your username'
  if (v.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : "That email doesn't look right"
  return /^[a-z0-9._]{2,30}$/.test(v) ? '' : 'Usernames use only letters, numbers, dots or underscores'
}

/** Currency symbol: 1–5 characters, no digits. */
export function checkCurrency(c) {
  const v = String(c || '').trim()
  if (!v) return ''
  if (v.length > 5) return 'Keep it to 5 characters or fewer'
  if (/\d/.test(v)) return "A currency symbol can't contain numbers"
  return ''
}
