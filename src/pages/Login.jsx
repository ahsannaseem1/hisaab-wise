import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, Loader2, Lock, Moon, PieChart, ScanFace, ShieldCheck, Sparkles, Sun, User, UserRound, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTheme } from '../context/ThemeContext'
import Orb from '../ui/Orb'
import { RoundBtn } from '../ui/kit'
import InstallHint from '../components/InstallHint'
import Logo from '../components/Logo'
import { useAuth } from '../context/AuthContext'
import { usernameToEmail } from '../lib/auth'
import { biometricAvailable, biometricLabel, passkeyErrorMessage } from '../lib/biometric'
import { friendlyError } from '../lib/errors'
import { checkUsername } from '../lib/validate'
import { writePref } from '../lib/storage'
import Tick from '../components/Tick'

export default function Login() {
  const { signIn, signInWithPasskey, enterGuest } = useAuth()
  const { theme, toggle } = useTheme()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [bio, setBio] = useState(false) // device can do Face ID / Touch ID
  const [bioBusy, setBioBusy] = useState(false)
  const label = biometricLabel()

  useEffect(() => {
    biometricAvailable().then(setBio)
  }, [])

  // ── Passkey autofill ("conditional mediation") ──
  // Tapping the Username field shows your account above the keyboard; picking it goes straight to
  // Face ID / fingerprint. Unlike a button-started passkey request, the system's "Use Passkey" sheet
  // never appears. The request waits in the background while the login screen is open.
  const condRef = useRef(null)
  const [autofill, setAutofill] = useState(false) // this browser supports passkey autofill
  const startAutofill = useCallback(() => {
    condRef.current?.abort()
    const ac = new AbortController()
    condRef.current = ac
    signInWithPasskey({ options: { mediation: 'conditional', signal: ac.signal } })
      .then(({ error }) => {
        if (ac.signal.aborted) return
        if (!error) return writePref('pl:hasPasskey', true)
        const msg = passkeyErrorMessage(error, label)
        const retry = !msg || error?.code === 'webauthn_challenge_expired'
        if (msg && !retry) {
          setError(msg)
          setShake((n) => n + 1)
        }
        // cancelled Face ID / challenge expired: be ready again for the next try
        if (retry || error?.code === 'webauthn_credential_not_found') setTimeout(() => !ac.signal.aborted && startAutofill(), 400)
      })
      .catch(() => {})
  }, [signInWithPasskey, label])
  useEffect(() => {
    let alive = true
    let renew
    const PKC = window.PublicKeyCredential
    // only on devices with Face ID / fingerprint (no network calls anywhere else)
    Promise.all([biometricAvailable(), Promise.resolve(PKC?.isConditionalMediationAvailable?.() ?? false).catch(() => false)])
      .then(([hasBio, cond]) => hasBio && cond)
      .then((ok) => {
        if (!alive || !ok) return
        setAutofill(true)
        startAutofill()
        renew = setInterval(startAutofill, 4 * 60 * 1000) // the server's challenge lasts 5 minutes
      })
    return () => {
      alive = false
      clearInterval(renew)
      condRef.current?.abort()
    }
  }, [startAutofill])

  const faceId = async () => {
    setError('')
    // One tap = the passkey request right away. (Only one passkey request can run at a time, so the
    // background autofill one is stopped first and restarted afterwards.)
    condRef.current?.abort()
    setBioBusy(true)
    let error
    try {
      ;({ error } = await signInWithPasskey())
    } catch (e) {
      error = e
    }
    setBioBusy(false)
    if (!error) return writePref('pl:hasPasskey', true)
    if (autofill) startAutofill()
    const msg = passkeyErrorMessage(error, label)
    if (msg) {
      setError(msg)
      setShake((n) => n + 1)
    }
  }

  const faceIdButton = (
    <motion.button type="button" whileTap={{ scale: 0.92 }} className="faceid-square" onClick={faceId} disabled={bioBusy || busy} aria-label={`Sign in with ${label}`} title={`Sign in with ${label}`}>
      {bioBusy ? <Loader2 className="spin" size={22} /> : <ScanFace size={24} strokeWidth={1.8} />}
      <Tick />
    </motion.button>
  )

  const submit = async (e) => {
    e.preventDefault()
    const userErr = checkUsername(username)
    if (userErr) {
      setError(userErr)
      return setShake((n) => n + 1)
    }
    setBusy(true)
    setError('')
    let error
    try {
      ;({ error } = await signIn(usernameToEmail(username), password))
    } catch (e) {
      error = e
    }
    setBusy(false)
    if (error) {
      setError(/invalid/i.test(error.message) ? 'Wrong username or password.' : friendlyError(error))
      setShake((n) => n + 1)
    } else {
      // Once signed in, offer to switch on Face ID for next time (asked once per sign-in).
      try {
        sessionStorage.setItem('pl:offerPasskey', '1')
      } catch {
        /* ignore */
      }
    }
  }

  return (
    <div className="login-split">
      {/* computers: brand panel on the left (hidden on phones) */}
      <aside className="login-hero" aria-hidden="true">
        <div className="login-hero-in">
          <Orb size={210} ring />
          <Logo size={48} />
          <p className="login-hero-tag">
            Your AI-powered <em>money companion</em>
          </p>
          <ul className="login-hero-points">
            <li>
              <Sparkles size={18} /> Hisaab AI answers questions about your money, privately
            </li>
            <li>
              <PieChart size={18} /> Budgets, savings goals and insights at a glance
            </li>
            <li>
              <WifiOff size={18} /> Works offline and syncs across your devices
            </li>
          </ul>
        </div>
      </aside>
    <div className="login-screen">
      <span className="sky-dots" aria-hidden="true" />
      <div className="login-top">
        <Orb size={58} />
        <RoundBtn icon={theme === 'dark' ? Sun : Moon} label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={toggle} className="glass" />
      </div>
      <motion.form
        key={shake}
        onSubmit={submit}
        className="login-form"
        initial={shake ? { x: 0 } : { opacity: 0, y: 24 }}
        animate={shake ? { x: [0, -12, 12, -8, 8, 0] } : { opacity: 1, y: 0 }}
        transition={shake ? { duration: 0.4 } : { type: 'spring', stiffness: 240, damping: 24 }}
      >
        <h1 className="login-title">Welcome back 👋</h1>
        <p className="login-sub">
          Sign in to continue managing your money with <Logo mark={false} className="logo-inline" />
        </p>

        <label className="field-label" htmlFor="login-user">
          Username
        </label>
        <div className="login-field">
          <User size={19} />
          <input
            id="login-user"
            type="text"
            autoComplete="username webauthn"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Username"
            aria-label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </div>
        <label className="field-label" htmlFor="login-pass">
          Password
        </label>
        <div className="login-field">
          <Lock size={19} />
          <input id="login-pass" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={19} /> : <Eye size={19} />}
            <Tick />
          </button>
        </div>
        <p className="forgot">Forgot your password? Ask the app owner to reset it.</p>

        <AnimatePresence>
          {error && (
            <motion.p className="form-error" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <div className="login-actions">
          <motion.button whileTap={{ scale: 0.97 }} className="btn-primary-lg grow" disabled={busy || bioBusy}>
            {busy ? <Loader2 className="spin" size={22} /> : 'Sign in'}
            <Tick />
          </motion.button>
          {bio && faceIdButton}
        </div>

        <button type="button" className="guest-link" onClick={enterGuest}>
          <UserRound size={16} /> Just looking? <strong>Try it as a guest</strong>
          <Tick />
        </button>
        <p className="private-note">
          <ShieldCheck size={14} /> Private app · accounts are created by the owner only
        </p>
      </motion.form>
      <InstallHint />
    </div>
    </div>
  )
}
