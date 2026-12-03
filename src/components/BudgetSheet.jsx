import { Loader2 } from 'lucide-react'
import { createElement, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useData } from '../context/DataContext'
import { cleanAmount, formatAmount } from '../lib/amount'
import { MAX_AMOUNT } from '../lib/errors'
import { getCurrency, money, parseAmount } from '../lib/format'
import { iconFor } from '../lib/icons'
import { sounds } from '../lib/sound'
import Sheet from './Sheet'
import Tick from './Tick'

/** Set / change / remove a category's monthly budget. */
export default function BudgetSheet({ open, category, onClose, preset }) {
  const { categories, save } = useData()
  const [catId, setCatId] = useState(category?.id || '')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    const first = category || categories.find((c) => !c.budget) || categories[0]
    setCatId(first?.id || '')
    setAmount(category?.budget ? cleanAmount(String(category.budget)) : preset ? cleanAmount(String(preset)) : '')
    setError('')
  }, [open, category, categories, preset])

  const submit = async (e, remove = false) => {
    e?.preventDefault()
    const n = remove ? null : parseAmount(amount)
    if (!remove && !(n > 0)) return setError('Enter a monthly amount')
    if (n > MAX_AMOUNT) return setError('That amount is too large')
    setBusy(true)
    try {
      const c = categories.find((x) => x.id === catId)
      await save('categories', { id: c.id, budget: n })
      sounds.success()
      toast.success(remove ? `Budget removed for ${c.name}` : `${c.name}: ${money(n)} a month`)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={category ? `${category.name} budget` : 'Add a budget'}>
      <form className="entry-form" onSubmit={submit}>
        {!category && (
          <div className="field">
            <label>Category</label>
            <div className="cat-grid">
              {categories.map((c) => (
                <button key={c.id} type="button" className={`cat-tile ${catId === c.id ? 'on' : ''}`} onClick={() => setCatId(c.id)} aria-pressed={catId === c.id}>
                  <span className="cat-tile-icon">{createElement(iconFor(c.icon), { size: 19, strokeWidth: 1.9 })}</span>
                  <span className="cat-tile-name">{c.name}</span>
                  <Tick />
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="budget-amt">Monthly limit</label>
          <div className="login-field">
            <span className="muted">{getCurrency()}</span>
            <input id="budget-amt" inputMode="decimal" placeholder="e.g. 25,000" value={formatAmount(amount)} onChange={(e) => setAmount(cleanAmount(e.target.value))} autoFocus />
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          {category?.budget ? (
            <button type="button" className="btn btn-danger" onClick={() => submit(null, true)} disabled={busy}>
              Remove
              <Tick />
            </button>
          ) : null}
          <button type="submit" className="btn-primary-lg grow" disabled={busy || !catId}>
            {busy ? <Loader2 className="spin" size={20} /> : 'Save budget'}
            <Tick />
          </button>
        </div>
      </form>
    </Sheet>
  )
}
