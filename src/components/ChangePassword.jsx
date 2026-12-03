import { Check, ChevronRight, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { friendlyError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import Sheet from './Sheet'
import Tick from './Tick'

const RULES = [
  { test: (p) => p.length >= 8, label: 'At least 8 characters' },
  { test: (p) => /[A-Za-z]/.test(p), label: 'A letter' },
  { test: (p) => /\d/.test(p), label: 'A number' },
]

/** Settings row + sheet: current password, new password twice. */
export default function ChangePassword() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="settings-row" onClick={() => setOpen(true)}>
        <KeyRound size={20} />
        <span className="grow">
          <strong>Change password</strong>
          <small className="muted">Your Face ID sign-in keeps working</small>
        </span>
        <ChevronRight size={18} className="muted" />
        <Tick />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Change password">
        {open && <PasswordForm onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  )
}

function Field({ id, label, value, onChange, autoComplete, show, autoFocus }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" type={show ? 'text' : 'password'} autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} />
    </div>
  )
}

function PasswordForm({ onDone }) {
  const { user } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const passed = RULES.map((r) => r.test(next))

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!current) return setError('Enter your current password')
    if (!passed.every(Boolean)) return setError('The new password needs at least 8 characters, with a letter and a number')
    if (next !== again) return setError("The new passwords don't match")
    if (next === current) return setError('The new password must be different from the current one')
    setBusy(true)
    try {
      // 1. Prove it's really you: check the current password.
      const { error: wrong } = await supabase.auth.signInWithPassword({ email: user.email, password: current })
      if (wrong) {
        setError(/invalid/i.test(wrong.message) ? 'Your current password is wrong' : friendlyError(wrong))
        return
      }
      // 2. Set the new one.
      const { error: failed } = await supabase.auth.updateUser({ password: next })
      if (failed) {
        const code = failed.code || ''
        setError(
          code === 'same_password'
            ? 'The new password must be different from the current one'
            : code === 'weak_password'
              ? failed.message
              : code === 'reauthentication_needed'
                ? 'Supabase asks for extra confirmation for password changes. Sign out and back in, then try again.'
                : friendlyError(failed),
        )
        return
      }
      toast.success('Password changed', { description: 'Use the new password next time you sign in.' })
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="entry-form">
      {/* lets the iPhone password manager offer to update the saved password */}
      <input type="text" name="username" autoComplete="username" value={user?.email?.split('@')[0] || ''} readOnly hidden />
      <Field id="pw-current" label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" show={show} autoFocus />
      <Field id="pw-new" label="New password" value={next} onChange={setNext} autoComplete="new-password" show={show} />
      <ul className="pw-rules" aria-label="Password rules">
        {RULES.map((r, i) => (
          <li key={r.label} className={passed[i] ? 'ok' : ''}>
            <Check size={14} /> {r.label}
          </li>
        ))}
      </ul>
      <Field id="pw-again" label="Type the new password again" value={again} onChange={setAgain} autoComplete="new-password" show={show} />
      <button type="button" className="btn btn-ghost small pw-show" onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff size={16} /> : <Eye size={16} />} {show ? 'Hide passwords' : 'Show passwords'}
        <Tick />
      </button>
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary grow" disabled={busy}>
          {busy ? <Loader2 className="spin" size={18} /> : 'Change password'}
          <Tick />
        </button>
      </div>
    </form>
  )
}
