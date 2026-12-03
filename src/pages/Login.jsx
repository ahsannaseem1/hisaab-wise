import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, Loader2, Lock, ScanFace, User, UserRound } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ThemeToggle } from '../components/Layout'
import InstallHint from '../components/InstallHint'
import Logo, { LogoMark } from '../components/Logo'
import { useAuth } from '../context/AuthContext'
import { usernameToEmail } from '../lib/auth'
import { biometricAvailable, biometricLabel, passkeyErrorMessage } from '../lib/biometric'
import { friendlyError } from '../lib/errors'
import { checkUsername } from '../lib/validate'
import { readPref, writePref } from '../lib/storage'
import Tick from '../components/Tick'

export default function Login() {
  const { signIn, signInWithPasskey, enterGuest } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)
  const [bio, setBio] = useState(false) // device can do Face ID / Touch ID
  const [bioBusy, setBioBusy] = useState(false)
  const label = biometricLabel()
  const setUpHere = readPref('pl:hasPasskey', false) // Face ID already set up on this device

  useEffect(() => {
    biometricAvailable().then(setBio)
  }, [])

  // ── Passkey autofill ("conditional mediation") ──
  // Tapping the Username field shows your account above the keyboard; picking it goes straight to
  // Face ID / fingerprint. Unlike a button-started passkey request, the system's "Use Passkey" sheet
  // never appears. The request waits in the background while the login screen is open.
  const userRef = useRef(null)
  const condRef = useRef(null)
  const [autofill, setAutofill] = useState(false) // this browser supports passkey autofill
  const [pickHint, setPickHint] = useState(false)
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
    if (autofill) {
      // open the keyboard on the Username field: your account is offered above it (no extra sheet)
      userRef.current?.focus()
      setPickHint(true)
      return
    }
    setBioBusy(true)
    let error
    try {
      ;({ error } = await signInWithPasskey())
    } catch (e) {
      error = e
    }
    setBioBusy(false)
    if (!error) return writePref('pl:hasPasskey', true)
    const msg = passkeyErrorMessage(error, label)
    if (msg) {
      setError(msg)
      setShake((n) => n + 1)
    }
  }

  const faceIdButton = (primary) => (
    <motion.button type="button" whileTap={{ scale: 0.97 }} className={`btn ${primary ? 'btn-primary btn-lg' : 'btn-ghost'} faceid-btn`} onClick={faceId} disabled={bioBusy || busy}>
      {bioBusy ? <Loader2 className="spin" size={20} /> : <ScanFace size={20} />} Sign in with {label}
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
    <div className="login">
      <div className="blobs" aria-hidden>
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
      <div className="login-theme">
        <ThemeToggle />
      </div>
      <motion.form
        key={shake}
        onSubmit={submit}
        className="login-card glass"
        initial={shake ? { x: 0 } : { opacity: 0, y: 30, scale: 0.96 }}
        animate={shake ? { x: [0, -12, 12, -8, 8, 0] } : { opacity: 1, y: 0, scale: 1 }}
        transition={shake ? { duration: 0.4 } : { type: 'spring', stiffness: 260, damping: 24 }}
      >
        <motion.div className="login-logo" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.15 }}>
          <LogoMark size={68} />
        </motion.div>
        <h1 className="login-wordmark">
          <Logo mark={false} urdu />
        </h1>
        <p className="muted">Welcome back. Sign in to continue.</p>

        {bio && setUpHere && (
          <>
            {faceIdButton(true)}
            <div className="or-divider">
              <span>or use your password</span>
            </div>
          </>
        )}

        <label className="login-field">
          <User size={18} />
          <input
            ref={userRef}
            type="text"
            autoComplete="username webauthn"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Username"
            aria-label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onBlur={() => setPickHint(false)}
            required
          />
        </label>
        <AnimatePresence>
          {pickHint && (
            <motion.p className="hint pick-hint" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <ScanFace size={14} /> Tap your account above the keyboard to use {label}
            </motion.p>
          )}
        </AnimatePresence>
        <label className="login-field">
          <Lock size={18} />
          <input type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="icon-btn small" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
            <Tick />
          </button>
        </label>

        <AnimatePresence>
          {error && (
            <motion.p className="form-error" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className={`btn ${bio && setUpHere ? 'btn-ghost' : 'btn-primary'} btn-lg`} disabled={busy || bioBusy}>
          {busy ? <Loader2 className="spin" size={20} /> : 'Sign in'}
          <Tick />
        </motion.button>
        {bio && !setUpHere && faceIdButton(false)}
        <button type="button" className="guest-link" onClick={enterGuest}>
          <UserRound size={16} /> Just looking? <strong>Try it as a guest</strong>
          <Tick />
        </button>
        <p className="muted tiny">Private app · accounts are created by the owner only</p>
      </motion.form>
      <InstallHint />
    </div>
  )
}
