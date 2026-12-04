// Receipt reading on the phone (used offline, for guests, or when the online reader isn't available):
// tesseract.js (served from this site) turns a prepared photo (lib/image.js forOcr) into text, then
// simple rules pick out the shop, total, date and payment method.

import { guessCategoryName } from './categorize'
import { todayISO } from './format'

let workerP = null
async function getWorker(onProgress) {
  if (!workerP) {
    workerP = import('tesseract.js').then(({ createWorker }) =>
      createWorker('eng', 1, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/',
        langPath: '/ocr',
        gzip: true,
        workerBlobURL: false, // the Content-Security-Policy doesn't allow blob: scripts
        logger: (m) => workerP.progress?.(m),
      }),
    )
  }
  workerP.progress = onProgress
  return workerP
}

export async function readImage(image, onProgress) {
  const worker = await getWorker((m) => {
    if (m.status === 'recognizing text') onProgress?.({ stage: 'Reading', pct: m.progress })
    else if (/loading|initializ/.test(m.status)) onProgress?.({ stage: 'Getting ready', pct: m.progress || 0 })
  })
  const { data } = await worker.recognize(image)
  return data.text || ''
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const pad = (n) => String(n).padStart(2, '0')
const num = (s) => Number(String(s).replace(/[,\s]/g, ''))

function findDate(text) {
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  let d
  if (m) d = `${m[1]}-${pad(m[2])}-${pad(m[3])}`
  if (!d && (m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/))) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    d = `${y}-${pad(m[2])}-${pad(m[1])}` // Pakistan: day first
  }
  if (!d && (m = text.match(/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(20\d{2}|\d{2})\b/i))) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    d = `${y}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(m[1])}`
  }
  if (!d) return null
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime()) || d > todayISO() || d < '2000-01-01') return null
  return d
}

function findTotal(lines) {
  const amountRe = /(\d{1,3}(?:[,\s]\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g
  const candidates = []
  lines.forEach((line, i) => {
    const l = line.toLowerCase()
    const strong = /(grand\s*total|net\s*(total|amount|payable)|total\s*(amount|payable|due)|amount\s*(due|payable)|to\s*pay|bill\s*amount|\btotal\b)/.test(l) && !/sub\s*-?\s*total|total\s*items|qty|discount|tax|gst/.test(l)
    const vals = [...line.matchAll(amountRe)].map((x) => num(x[1])).filter((v) => v > 0 && v < 1e8)
    for (const v of vals) candidates.push({ v, strong, i })
  })
  const strong = candidates.filter((c) => c.strong)
  if (strong.length) return Math.max(...strong.map((c) => c.v))
  // otherwise the largest money-looking number in the lower part of the receipt
  const lower = candidates.filter((c) => c.i >= lines.length * 0.4 && c.v >= 10)
  return lower.length ? Math.max(...lower.map((c) => c.v)) : null
}

function findMerchant(lines) {
  for (const raw of lines.slice(0, 6)) {
    const line = raw.replace(/[^A-Za-z0-9&'.\- ]/g, ' ').replace(/\s+/g, ' ').trim()
    if (line.length < 3 || !/[A-Za-z]{3}/.test(line)) continue
    if (/receipt|invoice|tax|ntn|strn|tel|phone|date|cash memo|welcome/i.test(line)) continue
    return line
      .toLowerCase()
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .slice(0, 40)
  }
  return null
}

function findMethod(text) {
  const t = text.toLowerCase()
  if (/jazz\s*cash/.test(t)) return 'JazzCash'
  if (/easy\s*paisa/.test(t)) return 'Easypaisa'
  if (/credit\s*card/.test(t)) return 'Credit card'
  if (/visa|master\s*card|mastercard|debit|card\s*(no|number|payment)|\*{2,}\s*\d{4}|x{4}/.test(t)) return 'Debit card'
  if (/\bcash\b|cash\s*(paid|received|tendered)|change\s*due/.test(t)) return 'Cash'
  if (/bank\s*transfer|ibft|raast/.test(t)) return 'Bank transfer'
  return null
}

/** Text → { amount, merchant, date, method, categoryHint } (any can be null) */
export function parseReceipt(text, mode = 'receipt') {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const merchant = findMerchant(lines)
  const method = mode === 'card' ? findMethod(text) || 'Debit card' : findMethod(text)
  return {
    amount: findTotal(lines),
    merchant,
    date: findDate(text),
    method,
    categoryHint: mode === 'bill' ? 'Bills' : guessCategoryName(`${merchant || ''} ${text.slice(0, 400)}`),
  }
}
