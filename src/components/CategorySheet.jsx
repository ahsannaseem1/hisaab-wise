import { motion } from 'framer-motion'
import { Check, Loader2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { cleanAmount, formatAmount } from '../lib/amount'
import { MAX_AMOUNT } from '../lib/errors'
import { checkTitle } from '../lib/validate'
import { getCurrency, parseAmount } from '../lib/format'
import { CATEGORY_ICONS } from '../lib/icons'
import { PALETTE, nextPaletteColor } from '../lib/palette'
import Sheet from './Sheet'
import { sounds } from '../lib/sound'
import Tick from './Tick'

export default function CategorySheet({ open, category, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'}>
      <CategoryForm key={category?.id ?? 'new'} category={category} onDone={onClose} />
    </Sheet>
  )
}

function CategoryForm({ category, onDone }) {
  const { categories, expenses, save, remove } = useData()
  const { theme } = useTheme()
  const [name, setName] = useState(category?.name ?? '')
  const [color, setColor] = useState(category?.color ?? nextPaletteColor(categories.map((c) => c.color)))
  const [icon, setIcon] = useState(category?.icon ?? 'wallet')
  const [budget, setBudget] = useState(category?.budget ? cleanAmount(String(category.budget)) : '')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false) // one tap = one save (see AddTx)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const count = category ? expenses.filter((e) => e.category_id === category.id).length : 0

  const submit = async (e) => {
    e.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ')
    const nameErr = checkTitle(clean, 40, 'name')
    if (nameErr) return setError(nameErr)
    const taken = categories.some((c) => c.id !== category?.id && c.name.toLowerCase() === clean.toLowerCase())
    if (taken) return setError('A category with this name already exists')
    const b = budget.trim() ? parseAmount(budget) : null
    if (b !== null && !(b >= 0)) return setError('Budget must be a number')
    if (b !== null && b > MAX_AMOUNT) return setError('That budget is too large')
    if (locked.current) return
    locked.current = true
    setBusy(true)
    try {
      const row = { name: clean, color, icon, budget: b }
      if (category) row.id = category.id
      else row.sort_order = categories.length
      await save('categories', row)
      toast.success(category ? 'Category updated' : 'Category added')
      onDone()
    } catch (err) {
      locked.current = false
      setError(err.code === '23505' ? 'A category with this name already exists' : err.message)
    } finally {
      setBusy(false)
    }
  }

  const del = async () => {
    if (!confirm) return setConfirm(true)
    setBusy(true)
    try {
      await remove('categories', category.id)
      sounds.remove()
      toast.success(`Deleted ${category.name}`)
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="entry-form">
      <div className="field">
        <label htmlFor="cat-name">Name</label>
        <input id="cat-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bike" autoFocus={!category} />
      </div>

      <div className="field">
        <label>Color</label>
        <div className="swatches">
          {PALETTE.map((p) => (
            <motion.button
              whileTap={{ scale: 0.85 }}
              type="button"
              key={p.light}
              className="swatch"
              style={{ background: theme === 'dark' ? p.dark : p.light }}
              onClick={() => setColor(p.light)}
              aria-label={p.name}
              aria-pressed={color === p.light}
            >
              {color === p.light && <Check size={16} color="#fff" strokeWidth={3} />}
              <Tick />
            </motion.button>
          ))}
        </div>
      </div>

      <div className="field">
        <label>Icon</label>
        <div className="icon-grid">
          {Object.entries(CATEGORY_ICONS).map(([k, Icon]) => (
            <motion.button whileTap={{ scale: 0.85 }} type="button" key={k} className={`icon-option ${icon === k ? 'active' : ''}`} onClick={() => setIcon(k)} aria-label={k} aria-pressed={icon === k}>
              <Icon size={18} />
              <Tick />
            </motion.button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="cat-budget">Monthly budget (optional)</label>
        <div className="input-prefix">
          <span>{getCurrency()}</span>
          <input id="cat-budget" className="input" inputMode="decimal" placeholder="No limit" value={formatAmount(budget)} onChange={(e) => setBudget(cleanAmount(e.target.value))} />
        </div>
        <small className="hint">You'll get a warning at 80% and an alert when you go over.</small>
      </div>

      {error && <p className="form-error">{error}</p>}
      {confirm && count > 0 && <p className="form-warn">This also deletes {count} expense{count === 1 ? '' : 's'} in this category.</p>}

      <div className="form-actions">
        {category && (
          <button type="button" className={`btn btn-danger ${confirm ? 'confirm' : ''}`} onClick={del} disabled={busy}>
            <Trash2 size={18} /> {confirm ? 'Tap to confirm' : 'Delete'}
            <Tick />
          </button>
        )}
        <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary grow" disabled={busy}>
          {busy ? <Loader2 className="spin" size={18} /> : category ? 'Save' : 'Add category'}
          <Tick />
        </motion.button>
      </div>
    </form>
  )
}
