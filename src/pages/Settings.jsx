import { motion } from 'framer-motion'
import { ChevronRight, FileSpreadsheet, LogOut, Moon, Plus, RefreshCw, Sun, Vibrate, VolumeX, Volume2 } from 'lucide-react'
import { Suspense, lazy, useState } from 'react'
import CategoryIcon from '../components/CategoryIcon'
import CategorySheet from '../components/CategorySheet'
import ChangePassword from '../components/ChangePassword'
import FaceIdSettings from '../components/FaceIdSettings'
import SoundLab from '../components/SoundLab'
import ThemePicker from '../components/ThemePicker'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useTheme } from '../context/ThemeContext'
import { displayName, prettyName } from '../lib/auth'
import { money } from '../lib/format'
import { checkCurrency } from '../lib/validate'
import { setSoundsOn, sounds, soundsOn } from '../lib/sound'
import { hapticsOn, setHapticsOn } from '../lib/haptics'
import { toast } from 'sonner'
import Tick from '../components/Tick'

// The Excel reader is large – only download it when Import is opened.
const ImportSheet = lazy(() => import('../components/ImportSheet'))

function Switch({ checked, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`switch ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
      <motion.span layout className="switch-knob" transition={{ type: 'spring', stiffness: 600, damping: 32 }} />
      <Tick />
    </button>
  )
}

export default function Settings() {
  const { categories, deductLoans, setDeductLoans, refresh, refreshing, pending, currency: savedCurrency, setCurrency: saveCurrency } = useData()
  const { theme, toggle } = useTheme()
  const { user, signOut, isGuest } = useAuth()
  const [catSheet, setCatSheet] = useState({ open: false, category: null })
  const [importOpen, setImportOpen] = useState(false)
  const [currency, setCurrency] = useState(savedCurrency)
  const [sound, setSound] = useState(soundsOn)
  const [buzz, setBuzz] = useState(hapticsOn)

  return (
    <div className="page settings">
      <h1 className="page-title">Settings</h1>

      <motion.section className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="section-head">
          <h3>Categories & budgets</h3>
          <button className="btn btn-ghost small" onClick={() => setCatSheet({ open: true, category: null })}>
            <Plus size={16} /> Add
            <Tick />
          </button>
        </div>
        <ul className="settings-list">
          {categories.map((c) => (
            <li key={c.id}>
              <button className="settings-row" onClick={() => setCatSheet({ open: true, category: c })}>
                <CategoryIcon icon={c.icon} color={c.color} size={36} />
                <span className="grow">
                  <strong>{c.name}</strong>
                  <small className="muted">{c.budget ? `Budget ${money(c.budget)} / month` : 'No budget'}</small>
                </span>
                <ChevronRight size={18} className="muted" />
                <Tick />
              </button>
            </li>
          ))}
        </ul>
      </motion.section>

      <motion.section className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}>
        <h3>Preferences</h3>
        <div className="settings-list">
          <div className="settings-row static">
            {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}
            <span className="grow">
              <strong>Dark mode</strong>
            </span>
            <Switch checked={theme === 'dark'} onChange={toggle} label="Dark mode" />
          </div>
          <div className="settings-row static theme-row">
            <span className="grow">
              <strong>Theme</strong>
              <small className="muted">Each one has a light and a dark version</small>
            </span>
          </div>
          <ThemePicker />
          <div className="settings-row static">
            {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
            <span className="grow">
              <strong>Sounds</strong>
              <small className="muted">Taps and celebrations. Follows your iPhone's silent switch.</small>
            </span>
            <Switch
              checked={sound}
              onChange={(v) => {
                setSoundsOn(v)
                setSound(v)
                if (v) sounds.success()
              }}
              label="Sounds"
            />
          </div>
          {sound && <SoundLab />}
          <div className="settings-row static">
            <span className="grow">
              <strong>Deduct paid loans from balance</strong>
              <small className="muted">Closing balance = income − expenses − paid loans</small>
            </span>
            <Switch checked={deductLoans} onChange={setDeductLoans} label="Deduct paid loans" />
          </div>
          <div className="settings-row static">
            <span className="grow">
              <strong>Currency symbol</strong>
            </span>
            <input
              className="input currency-input"
              value={currency}
              maxLength={5}
              onChange={(e) => setCurrency(e.target.value)}
              onBlur={() => {
                const bad = checkCurrency(currency)
                if (bad) {
                  toast.error(bad)
                  return setCurrency(savedCurrency)
                }
                const v = currency.trim() || 'Rs'
                setCurrency(v)
                saveCurrency(v)
              }}
              aria-label="Currency symbol"
            />
          </div>
          <div className="settings-row static">
            <Vibrate size={20} />
            <span className="grow">
              <strong>Haptics</strong>
              <small className="muted">A light tap you can feel on every button.</small>
            </span>
            <Switch
              checked={buzz}
              onChange={(v) => {
                setHapticsOn(v)
                setBuzz(v)
              }}
              label="Haptics"
            />
          </div>
        </div>
      </motion.section>

      <motion.section className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}>
        <h3>Data</h3>
        <div className="settings-list">
          <button className="settings-row" onClick={() => setImportOpen(true)}>
            <FileSpreadsheet size={20} />
            <span className="grow">
              <strong>Import from Excel</strong>
              <small className="muted">Bring in your monthly sheets (Nov-25, Dec-25…)</small>
            </span>
            <ChevronRight size={18} className="muted" />
            <Tick />
          </button>
          <button className="settings-row" onClick={refresh} disabled={refreshing}>
            <RefreshCw size={20} className={refreshing ? 'spin' : ''} />
            <span className="grow">
              <strong>Sync now</strong>
              <small className="muted">{pending ? `${pending} change${pending > 1 ? 's' : ''} waiting to sync` : 'Reload the latest data from the cloud'}</small>
            </span>
            <Tick />
          </button>
        </div>
      </motion.section>

      <motion.section className="card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}>
        <h3>Account</h3>
        <div className="settings-list">
          {isGuest ? (
            <p className="hint guest-note">You're exploring with sample data. Nothing you add or change is saved, and it all disappears when you exit.</p>
          ) : (
            <>
              <FaceIdSettings />
              <ChangePassword />
            </>
          )}
          <div className="settings-row static">
            <span className="grow">
              <small className="muted">Signed in as</small>
              <strong>{prettyName(user?.email)}</strong>
              {!isGuest && <small className="muted">Username: {displayName(user?.email)}</small>}
            </span>
          </div>
          <button
            className="settings-row danger"
            onClick={() => {
              if (pending && !window.confirm(`${pending} change${pending > 1 ? 's' : ''} made offline ${pending > 1 ? 'have' : 'has'} not synced yet. They stay on this phone and sync the next time you sign in here. Sign out anyway?`)) return
              signOut()
            }}
          >
            <LogOut size={20} />
            <span className="grow">
              <strong>{isGuest ? 'Exit guest mode' : 'Sign out'}</strong>
            </span>
            <Tick />
          </button>
        </div>
      </motion.section>

      <CategorySheet open={catSheet.open} category={catSheet.category} onClose={() => setCatSheet((s) => ({ ...s, open: false }))} />
      {importOpen && (
        <Suspense fallback={null}>
          <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} />
        </Suspense>
      )}
    </div>
  )
}
