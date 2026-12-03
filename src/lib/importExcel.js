import { read, utils } from 'xlsx'
import { MAX_AMOUNT } from './errors'
import { parseAmount, pad } from './format'

export const MAX_FILE_BYTES = 5 * 1024 * 1024
const clip = (s, n) => String(s).trim().slice(0, n).trim()

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** "Sep-26", "Sept 2026", "September_26" → "2026-09" */
export function monthFromSheetName(name) {
  const m = String(name).match(/([A-Za-z]{3,9})[\s\-_'.]*(\d{2,4})/)
  if (!m) return null
  const idx = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase())
  if (idx < 0) return null
  let year = Number(m[2])
  if (year < 100) year += 2000
  return `${year}-${pad(idx + 1)}`
}

const isText = (v) => typeof v === 'string' && v.trim() !== '' && Number.isNaN(parseAmount(v))
const asNum = (v) => {
  const n = parseAmount(v)
  return Number.isNaN(n) ? null : n
}

function classify(header) {
  const h = header.toLowerCase()
  if (/total|closing|balance/.test(h)) return null
  if (/loan/.test(h)) return { kind: 'loan' }
  if (/salary|income/.test(h)) return null
  const name = clip(header.replace(/expenses?/i, '').trim() || header, 40)
  return { kind: 'expense', category: name.charAt(0).toUpperCase() + name.slice(1) }
}

function findHeaderRow(rows) {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const row = rows[r] || []
    const hits = row.filter((v) => typeof v === 'string' && /personal|family|savings|others|loan/i.test(v))
    if (hits.length >= 2) return r
  }
  return -1
}

function parseIncome(rows, headerRow) {
  for (let r = 0; r < headerRow; r++) {
    const row = rows[r] || []
    const c = row.findIndex((v) => typeof v === 'string' && /salary|income/i.test(v))
    if (c < 0) continue
    const rest = row.slice(c + 1).filter((v) => v !== null && v !== '')
    // Prefer a "10,000 + 165,939 + 250,000" style breakdown.
    const textual = rest.find((v) => typeof v === 'string' && /\d/.test(v) && /\+/.test(v))
    if (textual) {
      const parts = textual.split('+').map(asNum).filter((n) => n !== null && n > 0)
      if (parts.length) return parts
    }
    const first = rest.map(asNum).find((n) => n !== null && n > 0)
    if (first) return [first]
  }
  return []
}

function parseSheet(ws, sheetName) {
  const rows = utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true })
  const month = monthFromSheetName(sheetName)
  const headerRow = findHeaderRow(rows)
  if (!month) return { sheetName, error: 'Could not read month from sheet name' }
  const now = new Date()
  if (month > `${now.getFullYear()}-${pad(now.getMonth() + 1)}`) return { sheetName, month, error: 'Future month' }
  if (headerRow < 0) return { sheetName, month, error: 'Could not find section headers' }

  const header = rows[headerRow]
  const cols = []
  header.forEach((v, c) => {
    if (typeof v === 'string' && v.trim()) cols.push({ col: c, title: v.trim() })
  })
  const width = Math.max(...rows.map((r) => (r ? r.length : 0)))

  const expenses = []
  const loans = []
  const incomeParts = parseIncome(rows, headerRow)

  cols.forEach((h, i) => {
    const section = classify(h.title)
    if (!section) return
    const start = h.col
    const end = (cols[i + 1]?.col ?? width) - 1
    const items = []
    for (let r = headerRow + 1; r < rows.length; r++) {
      const cells = (rows[r] || []).slice(start, end + 1)
      const texts = cells.filter(isText).map((s) => s.trim())
      const nums = cells.map(asNum).filter((n) => n !== null)
      if (!nums.length) continue
      const amount = nums[0]
      if (!(amount > 0) || amount > MAX_AMOUNT) continue

      if (section.kind === 'loan') {
        const statusText = texts.find((t) => /paid|pending/i.test(t))
        const title = texts.find((t) => t !== statusText) || 'Loan'
        const status = statusText && /pending/i.test(statusText) ? 'pending' : 'paid'
        items.push({ title, amount, status, untitled: !texts.length })
      } else {
        const title = texts[0]
        if (title && /^total/i.test(title)) continue
        items.push({ title: title || section.category, amount, untitled: !title })
      }
    }
    // Drop a trailing untitled "total" row (equals the sum of everything above it).
    const last = items[items.length - 1]
    if (last?.untitled && items.length > 1) {
      const before = items.slice(0, -1).reduce((s, x) => s + x.amount, 0)
      if (Math.abs(before - last.amount) < 1) items.pop()
    }
    for (const it of items) {
      const amount = Math.round(it.amount * 100) / 100
      if (section.kind === 'loan') loans.push({ title: clip(it.title, 120), amount, status: it.status })
      else expenses.push({ category: section.category, title: clip(it.title, 120), amount })
    }
  })

  return {
    sheetName,
    month,
    incomes: incomeParts.filter((a) => a <= MAX_AMOUNT).map((amount, i) => ({
      title: incomeParts.length > 1 ? `Salary #${i + 1}` : 'Salary',
      amount,
    })),
    expenses,
    loans,
  }
}

export async function parseWorkbook(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error('File is larger than 5 MB')
  if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) throw new Error('Please choose an Excel file (.xlsx)')
  const buf = await file.arrayBuffer()
  const wb = read(buf, { type: 'array', cellFormula: false, cellHTML: false, sheetRows: 2000 })
  const sheets = wb.SheetNames.map((n) => parseSheet(wb.Sheets[n], n))
  // Merge duplicates of the same month (keep the first).
  const seen = new Set()
  return sheets.filter((s) => {
    if (!s.month || s.error) return true
    if (seen.has(s.month)) return false
    seen.add(s.month)
    return true
  })
}
