const sum = (rows) => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)

export function summarize({ month, expenses, incomes, loans, deductLoans }) {
  const ex = expenses.filter((e) => e.month === month)
  const inc = incomes.filter((i) => i.month === month)
  const ln = loans.filter((l) => l.month === month)
  const byCategory = {}
  for (const e of ex) byCategory[e.category_id] = (byCategory[e.category_id] || 0) + e.amount
  const income = sum(inc)
  const spent = sum(ex)
  const loansPaid = sum(ln.filter((l) => l.status === 'paid'))
  const loansPending = sum(ln.filter((l) => l.status === 'pending'))
  const balance = income - spent - (deductLoans ? loansPaid : 0)
  return { income, spent, loansPaid, loansPending, balance, byCategory, expenses: ex, incomes: inc, loans: ln }
}

/** Ordered list of months (oldest→newest) ending at `endMonth`. */
export function monthRange(endMonth, count) {
  const [y, m] = endMonth.split('-').map(Number)
  const out = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

export function budgetState(spent, budget) {
  if (!budget) return { pct: 0, level: 'none' }
  const pct = spent / budget
  return { pct, level: pct > 1 ? 'over' : pct >= 0.8 ? 'near' : 'ok' }
}
