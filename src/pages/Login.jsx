import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react'
import { useState } from 'react'
import { ThemeToggle } from '../components/Layout'
import InstallHint from '../components/InstallHint'
import Logo, { LogoMark } from '../components/Logo'
import { useAuth } from '../context/AuthContext'
import { usernameToEmail } from '../lib/auth'
import { friendlyError } from '../lib/errors'

export default function Login() {
  const { signIn } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [shake, setShake] = useState(0)

  const submit = async (e) => {
    e.preventDefault()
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

        <label className="login-field">
          <User size={18} />
          <input
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Username"
            aria-label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </label>
        <label className="login-field">
          <Lock size={18} />
          <input type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="button" className="icon-btn small" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </label>

        <AnimatePresence>
          {error && (
            <motion.p className="form-error" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? <Loader2 className="spin" size={20} /> : 'Sign in'}
        </motion.button>
        <p className="muted tiny">Private app · accounts are created by the owner only</p>
      </motion.form>
      <InstallHint />
    </div>
  )
}
