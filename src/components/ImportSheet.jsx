import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useData } from '../context/DataContext'
import * as api from '../lib/api'
import { money, monthLabel } from '../lib/format'
import { parseWorkbook } from '../lib/importExcel'
import { nextPaletteColor } from '../lib/palette'
import Sheet from './Sheet'
import Tick from './Tick'

export default function ImportSheet({ open, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="Import from Excel" wide>
      {open && <ImportFlow onDone={onClose} />}
    </Sheet>
  )
}

const total = (rows) => rows.reduce((s, r) => s + r.amount, 0)

function ImportFlow({ onDone }) {
  const { categories, expenses, incomes, loans, reload } = useData()
  const [sheets, setSheets] = useState(null)
  const [selected, setSelected] = useState(new Set())
  const [replace, setReplace] = useState(true)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [drag, setDrag] = useState(false)
  const inputRef = useRef(null)

  const hasData = (m) => [expenses, incomes, loans].some((rows) => rows.some((r) => r.month === m))

  const onFile = async (file) => {
    if (!file) return
    try {
      setBusy(true)
      const parsed = await parseWorkbook(file)
      setSheets(parsed)
      setSelected(new Set(parsed.filter((s) => !s.error).map((s) => s.month)))
    } catch (e) {
      toast.error('Could not read that file', { description: /larger|excel file/i.test(e.message) ? e.message : 'Make sure it is a valid .xlsx workbook.' })
    } finally {
      setBusy(false)
    }
  }

  const toggle = (m) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(m)) n.delete(m)
      else n.add(m)
      return n
    })

  const runImport = async () => {
    const chosen = sheets.filter((s) => !s.error && selected.has(s.month))
    if (!chosen.length) return
    setBusy(true)
    try {
      // 1. Make sure every category in the file exists.
      setProgress('Preparing categories…')
      const byName = new Map(categories.map((c) => [c.name.toLowerCase(), c]))
      const missingByKey = new Map()
      for (const n of chosen.flatMap((s) => s.expenses.map((e) => e.category))) if (!byName.has(n.toLowerCase()) && !missingByKey.has(n.toLowerCase())) missingByKey.set(n.toLowerCase(), n)
      const missing = [...missingByKey.values()]
      const used = categories.map((c) => c.color)
      const newCats = missing.map((name, i) => {
        const color = nextPaletteColor(used)
        used.push(color)
        return { name, color, icon: 'wallet', sort_order: categories.length + i }
      })
      if (newCats.length) (await api.upsertCategories(newCats)).forEach((c) => byName.set(c.name.toLowerCase(), c))
      // A category may already exist on the server (e.g. added on another device) – fetch it.
      if ([...missingByKey.keys()].some((k) => !byName.has(k))) (await api.loadAll()).categories.forEach((c) => byName.set(c.name.toLowerCase(), c))

      // 2. Insert the new rows first, so a failed import never loses existing data.
      const months = chosen.map((s) => s.month)
      const ex = chosen.flatMap((s) =>
        s.expenses.map((e) => ({ month: s.month, spent_on: `${s.month}-01`, title: e.title, amount: e.amount, category_id: byName.get(e.category.toLowerCase()).id })),
      )
      const inc = chosen.flatMap((s) => s.incomes.map((i) => ({ month: s.month, received_on: `${s.month}-01`, title: i.title, amount: i.amount })))
      const ln = chosen.flatMap((s) => s.loans.map((l) => ({ month: s.month, due_on: `${s.month}-01`, title: l.title, amount: l.amount, status: l.status })))
      // Remember what was there before, so "replace" can remove exactly those rows afterwards.
      const old = replace
        ? Object.fromEntries(Object.entries({ expenses, incomes, loans }).map(([t, rows]) => [t, rows.filter((r) => months.includes(r.month)).map((r) => r.id)]))
        : null
      setProgress(`Importing ${ex.length} expenses…`)
      await api.insertMany('expenses', ex)
      setProgress('Importing income & loans…')
      await api.insertMany('incomes', inc)
      await api.insertMany('loans', ln)

      // 3. Optionally remove the entries that were there before.
      if (old) {
        setProgress('Removing old entries…')
        for (const [t, ids] of Object.entries(old)) await api.deleteIds(t, ids)
      }
      await reload()
      toast.success(`Imported ${chosen.length} month${chosen.length === 1 ? '' : 's'}`, {
        description: `${ex.length} expenses · ${inc.length} income · ${ln.length} loans`,
      })
      onDone()
    } catch (e) {
      toast.error('Import failed', { description: `${e.message} Your existing entries were not removed.` })
      reload()
    } finally {
      setBusy(false)
      setProgress('')
    }
  }

  if (!sheets)
    return (
      <div className="import">
        <motion.button
          type="button"
          className={`dropzone ${drag ? 'drag' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            onFile(e.dataTransfer.files?.[0])
          }}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
        >
          {busy ? <Loader2 className="spin" size={40} /> : <UploadCloud size={40} />}
          <strong>Choose your .xlsx file</strong>
          <span>One sheet per month, named like “Sep-26”. Sections: Personal, Family, Savings, Others, Loan and a “Salary Received” row.</span>
          <Tick />
        </motion.button>
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.xlsm" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
    )

  const chosenCount = sheets.filter((s) => !s.error && selected.has(s.month)).length

  return (
    <div className="import">
      <p className="hint">Found {sheets.length} sheet{sheets.length === 1 ? '' : 's'}. Pick the months to import:</p>
      <motion.ul className="import-list" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
        {sheets.map((s) => (
          <motion.li key={s.sheetName} variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }}>
            {s.error ? (
              <div className="import-row disabled">
                <AlertTriangle size={18} />
                <div>
                  <strong>{s.sheetName}</strong>
                  <small>Skipped: {s.error}</small>
                </div>
              </div>
            ) : (
              <label className="import-row">
                <input type="checkbox" checked={selected.has(s.month)} onChange={() => toggle(s.month)} />
                <FileSpreadsheet size={18} />
                <div>
                  <strong>
                    {monthLabel(s.month)} {hasData(s.month) && <span className="badge">has data</span>}
                  </strong>
                  <small>
                    {s.expenses.length} expenses · {money(total(s.expenses))} spent · income {money(total(s.incomes))}
                    {s.loans.length ? ` · ${s.loans.length} loans` : ''}
                  </small>
                </div>
              </label>
            )}
          </motion.li>
        ))}
      </motion.ul>

      <label className="toggle-row">
        <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
        <span>
          <strong>Replace existing entries</strong>
          <small>Clears those months first so nothing is duplicated.</small>
        </span>
      </label>

      <AnimatePresence>{progress && <motion.p className="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{progress}</motion.p>}</AnimatePresence>

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={() => setSheets(null)} disabled={busy}>
          Choose another file
          <Tick />
        </button>
        <motion.button whileTap={{ scale: 0.97 }} className="btn btn-primary grow" onClick={runImport} disabled={busy || !chosenCount}>
          {busy ? <Loader2 className="spin" size={18} /> : `Import ${chosenCount} month${chosenCount === 1 ? '' : 's'}`}
          <Tick />
        </motion.button>
      </div>
    </div>
  )
}
