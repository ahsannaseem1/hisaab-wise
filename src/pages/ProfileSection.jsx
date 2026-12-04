import { Reorder, motion, useDragControls } from 'framer-motion'
import { ArrowDown, ArrowUp, ChevronRight, Eye, EyeOff, FileSpreadsheet, GripVertical, Moon, Plus, RotateCcw, Sun, Trash2, Vibrate, Volume2, VolumeX } from 'lucide-react'
import { Suspense, createElement, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import CategorySheet from '../components/CategorySheet'
import CurrencyPicker from '../components/CurrencyPicker'
import ChangePassword from '../components/ChangePassword'
import FaceIdSettings from '../components/FaceIdSettings'
import SoundLab from '../components/SoundLab'
import ThemePicker from '../components/ThemePicker'
import Tick from '../components/Tick'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { displayName, prettyName } from '../lib/auth'
import { layoutList, saveOrder, setHidden, useCatLayout } from '../lib/catLayout'
import { clearChat } from '../lib/hisaabAI'
import { aiPrefs } from '../lib/onlineAI'
import { hapticsOn, setHapticsOn } from '../lib/haptics'
import { money } from '../lib/format'
import { PAY_ICONS, allMethods, payIcon, resetMethods, saveMethods } from '../lib/payments'
import { setSoundsOn, sounds, soundsOn } from '../lib/sound'
import { readPref, writePref } from '../lib/storage'
import { NOTIF_KINDS, notifSettings, saveNotifSettings } from '../lib/notify'
import { BackBtn, IconTile, Screen, Segmented, TopBar } from '../ui/kit'

const ImportSheet = lazy(() => import('../components/ImportSheet'))

export function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
      <motion.span layout className="switch-knob" transition={{ type: 'spring', stiffness: 600, damping: 32 }} />
      <Tick />
    </button>
  )
}

function SwitchRow({ icon, title, text, checked, onChange }) {
  return (
    <div className="pref-row">
      {icon && <IconTile Icon={icon} size={40} />}
      <span className="grow">
        <strong>{title}</strong>
        {text && <small>{text}</small>}
      </span>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

function Personal() {
  const { user, isGuest } = useAuth()
  const [name, setName] = useState(() => readPref('pl:displayName', '') || '')
  const save = () => {
    const v = name.trim().slice(0, 40)
    writePref('pl:displayName', v)
    window.dispatchEvent(new Event('hw:name'))
    toast.success(v ? `You'll be called ${v}` : 'Using the name from your username')
  }
  return (
    <>
      <section className="card form-card">
        <div className="field">
          <label htmlFor="disp-name">Display name</label>
          <input id="disp-name" className="input" placeholder={isGuest ? 'Guest' : prettyName(user?.email)} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={save} disabled={isGuest} />
          <p className="hint">Shown in greetings and by Hisaab AI. Leave empty to use your username.</p>
        </div>
        <div className="info-row">
          <span>Username</span>
          <strong>{isGuest ? '—' : displayName(user?.email)}</strong>
        </div>
        <div className="info-row">
          <span>Account</span>
          <strong>{isGuest ? 'Guest (demo)' : 'Created by the app owner'}</strong>
        </div>
      </section>
      <p className="hint center-text">Usernames can only be changed by the app owner.</p>
    </>
  )
}

function Payments() {
  const [kind, setKind] = useState('expense')
  const [list, setList] = useState(() => allMethods('expense'))
  const [newName, setNewName] = useState('')
  const [newIcon, setNewIcon] = useState('card')
  const switchKind = (k) => {
    setKind(k)
    setList(allMethods(k))
  }
  const commit = (next) => {
    setList(next)
    saveMethods(kind, next)
  }
  const move = (i, d) => {
    const next = [...list]
    const j = i + d
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    commit(next)
  }
  const add = () => {
    const n = newName.trim().slice(0, 40)
    if (!n) return
    if (list.some((m) => m.name.toLowerCase() === n.toLowerCase())) return toast.error('That method already exists')
    commit([...list, { id: `c-${Date.now().toString(36)}`, name: n, icon: newIcon, hidden: false }])
    setNewName('')
    toast.success(`Added ${n}`)
  }
  return (
    <>
      <Segmented
        id="paykind"
        value={kind}
        onChange={switchKind}
        options={[
          { value: 'expense', label: 'For expenses' },
          { value: 'income', label: 'For income' },
        ]}
      />
      <section className="card pay-editor">
        {list.map((m, i) => (
          <div key={m.id + i} className={`pay-edit-row ${m.hidden ? 'is-hidden' : ''}`}>
            <IconTile Icon={payIcon(m.icon)} size={40} />
            <input
              className="pay-edit-name"
              value={m.name}
              maxLength={40}
              aria-label="Method name"
              onChange={(e) => setList(list.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))}
              onBlur={(e) => {
                const v = e.target.value.trim()
                commit(list.map((x, k) => (k === i ? { ...x, name: v || m.name } : x)))
              }}
            />
            <button type="button" className="icon-btn small" aria-label={m.hidden ? `Show ${m.name}` : `Hide ${m.name}`} onClick={() => commit(list.map((x, k) => (k === i ? { ...x, hidden: !x.hidden } : x)))}>
              {m.hidden ? <EyeOff size={17} /> : <Eye size={17} />}
              <Tick />
            </button>
            <button type="button" className="icon-btn small" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp size={17} />
              <Tick />
            </button>
            <button type="button" className="icon-btn small" aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown size={17} />
              <Tick />
            </button>
            {m.id.startsWith('c-') && (
              <button type="button" className="icon-btn small danger-ic" aria-label={`Delete ${m.name}`} onClick={() => commit(list.filter((_, k) => k !== i))}>
                <Trash2 size={17} />
                <Tick />
              </button>
            )}
          </div>
        ))}
      </section>
      <section className="card form-card">
        <div className="field">
          <label htmlFor="new-pay">Add your own (e.g. Meezan Bank, HBL card)</label>
          <div className="add-pay">
            <input id="new-pay" className="input" placeholder="Name" value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
            <button type="button" className="btn btn-primary" onClick={add} disabled={!newName.trim()}>
              <Plus size={17} /> Add
              <Tick />
            </button>
          </div>
          <div className="icon-pick">
            {Object.keys(PAY_ICONS).map((k) => (
              <button key={k} type="button" className={newIcon === k ? 'on' : ''} onClick={() => setNewIcon(k)} aria-label={`Icon ${k}`} aria-pressed={newIcon === k}>
                {createElement(PAY_ICONS[k], { size: 18 })}
                <Tick />
              </button>
            ))}
          </div>
        </div>
      </section>
      <button
        type="button"
        className="link-btn center"
        onClick={() => {
          resetMethods(kind)
          setList(allMethods(kind))
          toast.success('Back to the default list')
        }}
      >
        <RotateCcw size={15} /> Reset to defaults
        <Tick />
      </button>
      <p className="hint center-text">Old transactions keep the method they were saved with. Hidden methods just aren’t offered when adding.</p>
    </>
  )
}

function Notifs() {
  const [s, setS] = useState(notifSettings)
  const set = (k, v) => {
    const next = { ...s, [k]: v }
    setS(next)
    saveNotifSettings(next)
  }
  return (
    <section className="card prefs-card">
      {NOTIF_KINDS.map(([k, title, text]) => (
        <SwitchRow key={k} title={title} text={text} checked={s[k] !== false} onChange={(v) => set(k, v)} />
      ))}
      <p className="hint">Notifications appear inside the app (bell on Home). They’re worked out on your phone from your own data.</p>
    </section>
  )
}

function Security() {
  const { isGuest } = useAuth()
  if (isGuest) return <p className="card hint">Face ID and passwords belong to real accounts, so they’re not available in the demo.</p>
  return (
    <section className="card prefs-card">
      <FaceIdSettings />
      <ChangePassword />
    </section>
  )
}

function AiPrefs() {
  const [p, setP] = useState(aiPrefs)
  const { isGuest: guest } = useAuth()
  const set = (k, v) => {
    const next = { ...p, [k]: v }
    setP(next)
    writePref('pl:aiPrefs', next)
  }
  return (
    <>
      <section className="card prefs-card">
        {!guest && (
          <SwitchRow
            title="Online AI (Google Gemini)"
            text={p.online ? 'Smarter answers and receipt reading. Sends a money summary (totals, categories, budgets, goals, recent amounts) – never your name, email or notes.' : 'Off: Hisaab AI and receipt scanning work only on this phone.'}
            checked={p.online}
            onChange={(v) => set('online', v)}
          />
        )}
        <SwitchRow title="Money tips" text="Hisaab AI insights in Notifications and on budgets" checked={p.tips} onChange={(v) => set('tips', v)} />
        <SwitchRow title="Typing animation" text="Answers appear word by word" checked={p.typing} onChange={(v) => set('typing', v)} />
        <button
          type="button"
          className="settings-row"
          onClick={() => {
            clearChat()
            toast.success('Chat history cleared')
          }}
        >
          <Trash2 size={19} />
          <span className="grow">
            <strong>Clear chat history</strong>
            <small className="muted">Conversations are kept on this phone only</small>
          </span>
          <Tick />
        </button>
      </section>
      <p className="hint center-text">
        {guest || !p.online
          ? 'Private: Hisaab AI is working entirely on this phone. Nothing is sent to an AI company.'
          : 'With Online AI on, questions and receipt photos go to Google Gemini through Hisaab Wise’s own server (your key is never in the app). Turn it off any time to keep everything on this phone. Commands like setting budgets are always worked out on the phone.'}
      </p>
    </>
  )
}

const FAQ = [
  ['How do I add an expense?', 'Tap + in the bar at the bottom, enter the amount, pick a category and how you paid, then Save.'],
  ['Does it work without internet?', 'Yes. Everything you add is saved on your phone and synced automatically when you are back online.'],
  ['What is Hisaab AI?', 'A built-in assistant that answers questions about your own money: where it went, how to save, budgets and goals. Signed in and online it uses Google Gemini for smarter answers (a money summary is sent, never your name or notes); you can switch that off in Hisaab AI preferences and it then works only on your phone.'],
  ['Can I scan receipts?', 'Yes: tap the scan icon on Home. Hisaab AI reads the photo (online with Gemini, or on your phone when offline or Online AI is off) and fills in the amount, shop, date and category for you to check.'],
  ['How do I get an account?', 'Accounts are created by the app owner only. Ask them for a username and password.'],
  ['I forgot my password', 'Ask the app owner to reset it. If Face ID is set up, you can still sign in with it.'],
]
function Help() {
  const [open, setOpen] = useState(0)
  return (
    <section className="card faq">
      {FAQ.map(([q, a], i) => (
        <div key={q} className={`faq-item ${open === i ? 'open' : ''}`}>
          <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
            <span className="grow">{q}</span>
            <ChevronRight size={18} className="faq-chev" />
            <Tick />
          </button>
          {open === i && <p>{a}</p>}
        </div>
      ))}
    </section>
  )
}

function Categories() {
  const { categories, incomeCategories, incomes, month, summary, features } = useData()
  const [params] = useSearchParams()
  const [kind, setKind] = useState(params.get('kind') === 'income' ? 'income' : 'expense')
  const layout = useCatLayout()
  const own = kind === 'income' ? incomeCategories : categories
  const list = useMemo(() => layoutList(kind, own, layout), [kind, own, layout])
  // the list being dragged (saved when the drag ends)
  const [items, setItems] = useState(list)
  const latest = useRef(list)
  useEffect(() => {
    setItems(list)
    latest.current = list
  }, [list])
  const reorder = (next) => {
    setItems(next)
    latest.current = next
  }
  const move = (i, d) => {
    const next = [...items]
    const j = i + d
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    reorder(next)
    saveOrder(kind, next)
  }
  const toggle = (e) => {
    setHidden(e, !e.hidden)
    toast(e.hidden ? `${e.name} shows again when adding` : `${e.name} hidden`, { description: e.hidden ? undefined : 'Its transactions still show and still count.' })
  }
  const [sheet, setSheet] = useState({ open: false, category: null, preset: null })
  const incomeThisMonth = useMemo(() => {
    const m = {}
    for (const r of incomes) if (r.month === month && r.category_id) m[r.category_id] = (m[r.category_id] || 0) + r.amount
    return m
  }, [incomes, month])
  const incomeReady = !!features?.incomeCategories
  const sub = (e) => {
    if (e.suggested) return 'Suggested · added when you first use it'
    if (kind === 'income') return incomeThisMonth[e.id] ? `${money(incomeThisMonth[e.id])} this month` : 'Nothing this month'
    return [e.budget ? `Budget ${money(e.budget)} / month` : 'No budget', summary.byCategory[e.id] ? `${money(summary.byCategory[e.id])} spent` : null].filter(Boolean).join(' · ')
  }
  return (
    <>
      <Segmented
        id="catkind"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'expense', label: 'Expenses' },
          { value: 'income', label: 'Income' },
        ]}
      />
      {kind === 'income' && !incomeReady ? (
        <section className="card info-card">
          <h3>One database update needed</h3>
          <p className="muted">
            Income categories (Salary, Freelance, Business …) need a small update to your database. Run <code>supabase/migrations/2026-12-05_income_categories.sql</code> once in Supabase → SQL Editor. Everything else keeps working until then.
          </p>
        </section>
      ) : (
        <>
          <section className="card list-card cat-editor">
            <Reorder.Group as="ul" axis="y" values={items} onReorder={reorder} className="tx-list">
              {items.map((e, i) => (
                <CatEditRow
                  key={e.key}
                  entry={e}
                  first={i === 0}
                  last={i === items.length - 1}
                  sub={sub(e)}
                  onOpen={() => setSheet({ open: true, category: e.cat || null, preset: e.suggested || null })}
                  onToggle={() => toggle(e)}
                  onUp={() => move(i, -1)}
                  onDown={() => move(i, 1)}
                  onDrop={() => saveOrder(kind, latest.current)}
                />
              ))}
            </Reorder.Group>
          </section>
          <p className="hint cat-hint">Drag to reorder. Hidden categories don't show when adding a transaction, but their transactions still show and still count.</p>
          <button type="button" className="btn-primary-lg" onClick={() => setSheet({ open: true, category: null, preset: null })}>
            <Plus size={19} /> {kind === 'income' ? 'New income category' : 'New category'}
            <Tick />
          </button>
        </>
      )}
      <CategorySheet open={sheet.open} category={sheet.category} kind={kind} preset={sheet.preset} onClose={() => setSheet({ open: false, category: null, preset: null })} />
    </>
  )
}

function CatEditRow({ entry: e, first, last, sub, onOpen, onToggle, onUp, onDown, onDrop }) {
  const controls = useDragControls()
  return (
    <Reorder.Item as="li" value={e} dragListener={false} dragControls={controls} onDragEnd={onDrop} className={`cat-edit-row ${e.hidden ? 'is-hidden' : ''}`} whileDrag={{ scale: 1.02, zIndex: 5 }}>
      <span className="drag-handle" onPointerDown={(ev) => controls.start(ev)} aria-hidden="true">
        <GripVertical size={18} />
      </span>
      <button type="button" className="cat-edit-main" onClick={onOpen}>
        <IconTile icon={e.icon} size={40} />
        <span className="tx-main">
          <span className="tx-title">{e.name}</span>
          <span className="tx-sub">{e.hidden ? `Hidden · ${sub}` : sub}</span>
        </span>
        <Tick />
      </button>
      <button type="button" className="icon-btn small" aria-label={e.hidden ? `Show ${e.name}` : `Hide ${e.name}`} aria-pressed={e.hidden} onClick={onToggle}>
        {e.hidden ? <EyeOff size={17} /> : <Eye size={17} />}
        <Tick />
      </button>
      <span className="cat-move">
        <button type="button" className="icon-btn tiny" aria-label={`Move ${e.name} up`} disabled={first} onClick={onUp}>
          <ArrowUp size={14} />
        </button>
        <button type="button" className="icon-btn tiny" aria-label={`Move ${e.name} down`} disabled={last} onClick={onDown}>
          <ArrowDown size={14} />
        </button>
      </span>
    </Reorder.Item>
  )
}

function Appearance() {
  const { theme, toggle } = useTheme()
  return (
    <section className="card prefs-card">
      <SwitchRow icon={theme === 'dark' ? Moon : Sun} title="Dark mode" checked={theme === 'dark'} onChange={toggle} />
      <div className="pref-sub">
        <strong>Theme</strong>
        <small className="muted">Each one has a light and a dark version</small>
      </div>
      <ThemePicker />
    </section>
  )
}

function Sounds() {
  const [sound, setSound] = useState(soundsOn)
  const [buzz, setBuzz] = useState(hapticsOn)
  return (
    <section className="card prefs-card">
      <SwitchRow
        icon={sound ? Volume2 : VolumeX}
        title="Sounds"
        text="Taps and celebrations. Follows your iPhone's silent switch."
        checked={sound}
        onChange={(v) => {
          setSoundsOn(v)
          setSound(v)
          if (v) sounds.success()
        }}
      />
      {sound && <SoundLab />}
      <SwitchRow
        icon={Vibrate}
        title="Haptics"
        text="A light tap you can feel on every button."
        checked={buzz}
        onChange={(v) => {
          setHapticsOn(v)
          setBuzz(v)
        }}
      />
    </section>
  )
}

function ImportSec() {
  const { isGuest } = useAuth()
  const [open, setOpen] = useState(false)
  return (
    <section className="card prefs-card">
      <div className="pref-row">
        <IconTile Icon={FileSpreadsheet} size={40} />
        <span className="grow">
          <strong>Import from Excel</strong>
          <small>One sheet per month (Nov-25, Dec-25…). You can preview before anything is saved.</small>
        </span>
      </div>
      {isGuest ? (
        <p className="hint">Import is turned off in the demo, because guest data is never saved.</p>
      ) : (
        <button type="button" className="btn-primary-lg" onClick={() => setOpen(true)}>
          Choose a file
          <Tick />
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <ImportSheet open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </section>
  )
}

function Currency() {
  const { currency, setCurrency, deductLoans, setDeductLoans } = useData()
  return (
    <section className="card prefs-card">
      <div className="field">
        <label>Currency</label>
        <CurrencyPicker
          value={currency}
          onChange={(v) => {
            setCurrency(v)
            toast.success(`Amounts now show as ${v} 1,000`)
          }}
        />
        <p className="hint">Only the symbol changes, not the amounts.</p>
      </div>
      <SwitchRow title="Deduct paid loans from balance" text="Balance = income − expenses − paid loans" checked={deductLoans} onChange={setDeductLoans} />
    </section>
  )
}

const SECTIONS = {
  personal: ['Personal information', Personal],
  payments: ['Payment methods', Payments],
  notifications: ['Notifications', Notifs],
  security: ['Security & Face ID', Security],
  ai: ['Hisaab AI preferences', AiPrefs],
  help: ['Help & Support', Help],
  categories: ['Categories & budgets', Categories],
  appearance: ['Appearance', Appearance],
  sounds: ['Sounds & haptics', Sounds],
  import: ['Import from Excel', ImportSec],
  currency: ['Currency', Currency],
}

export default function ProfileSection() {
  const { section } = useParams()
  const navigate = useNavigate()
  const entry = useMemo(() => SECTIONS[section], [section])
  if (!entry) return <Navigate to="/profile" replace />
  const [title, Body] = entry
  return (
    <Screen variant="soft" className="pg-mid">
      <TopBar left={<BackBtn />} title={title} />
      <Body navigate={navigate} />
    </Screen>
  )
}
