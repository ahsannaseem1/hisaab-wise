// Payment methods: how money came in (income) or went out (expense).
// Stored on each transaction as plain text (the method's name). Each person can rename, hide,
// reorder and add their own (Profile → Payment methods); that list is a personal setting.

import { Banknote, Building2, CreditCard, FileText, Landmark, MoreHorizontal, Smartphone, Wallet } from 'lucide-react'
import { readPref, writePref } from './storage'

export const PAY_ICONS = { cash: Banknote, bank: Landmark, card: CreditCard, cheque: FileText, mobile: Smartphone, other: MoreHorizontal, wallet: Wallet, building: Building2 }
export const payIcon = (icon) => PAY_ICONS[icon] || Wallet

const DEFAULTS = {
  expense: [
    { id: 'cash', name: 'Cash', icon: 'cash' },
    { id: 'debit', name: 'Debit card', icon: 'card' },
    { id: 'credit', name: 'Credit card', icon: 'card' },
    { id: 'bank', name: 'Bank transfer', icon: 'bank' },
    { id: 'jazzcash', name: 'JazzCash', icon: 'mobile' },
    { id: 'easypaisa', name: 'Easypaisa', icon: 'mobile' },
    { id: 'other', name: 'Other', icon: 'other' },
  ],
  income: [
    { id: 'cash', name: 'Cash', icon: 'cash' },
    { id: 'bank', name: 'Bank transfer', icon: 'bank' },
    { id: 'cheque', name: 'Cheque', icon: 'cheque' },
    { id: 'jazzcash', name: 'JazzCash', icon: 'mobile' },
    { id: 'easypaisa', name: 'Easypaisa', icon: 'mobile' },
    { id: 'other', name: 'Other', icon: 'other' },
  ],
}

export const PAY_KEY = 'pl:payMethods'
export const kindOf = (table) => (table === 'incomes' ? 'income' : 'expense')

/** The person's methods for 'income' | 'expense' (all, including hidden), in their order. */
export function allMethods(kind) {
  const saved = readPref(PAY_KEY, null)?.[kind]
  if (!Array.isArray(saved) || !saved.length) return DEFAULTS[kind].map((m) => ({ ...m, hidden: false }))
  return saved.filter((m) => m && typeof m.name === 'string').map((m) => ({ id: String(m.id), name: m.name.slice(0, 40), icon: m.icon || 'wallet', hidden: !!m.hidden }))
}
export const visibleMethods = (kind) => allMethods(kind).filter((m) => !m.hidden)

export function saveMethods(kind, list) {
  const all = readPref(PAY_KEY, null) || {}
  writePref(PAY_KEY, { ...all, [kind]: list })
}
export const resetMethods = (kind) => saveMethods(kind, DEFAULTS[kind].map((m) => ({ ...m, hidden: false })))

/** Last method used for this kind (pre-selected next time). */
export const lastMethod = (kind) => readPref(`pl:lastPay:${kind}`, null)
export const rememberMethod = (kind, name) => name && writePref(`pl:lastPay:${kind}`, name)

/** Icon for a stored method name (custom names fall back to a sensible guess). */
export function iconForMethod(name) {
  if (!name) return Wallet
  const m = [...allMethods('expense'), ...allMethods('income')].find((x) => x.name.toLowerCase() === name.toLowerCase())
  if (m) return payIcon(m.icon)
  const n = name.toLowerCase()
  if (/cash/.test(n)) return Banknote
  if (/card|visa|master/.test(n)) return CreditCard
  if (/bank|transfer|hbl|meezan|ubl|mcb|alfalah/.test(n)) return Landmark
  if (/jazz|easy|wallet|sadapay|nayapay/.test(n)) return Smartphone
  if (/cheque|check/.test(n)) return FileText
  return Wallet
}

/** Group a method name into cash / card / bank / mobile / other (for Insights). */
export function methodGroup(name) {
  if (!name) return 'Not set'
  const n = name.toLowerCase()
  if (/cash/.test(n)) return 'Cash'
  if (/card|visa|master/.test(n)) return 'Card'
  if (/jazz|easy|sadapay|nayapay|wallet/.test(n)) return 'Mobile wallet'
  if (/bank|transfer|cheque|check|hbl|meezan|ubl|mcb|alfalah/.test(n)) return 'Bank'
  return 'Other'
}
