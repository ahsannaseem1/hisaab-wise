import { AnimatePresence, motion } from 'framer-motion'
import { RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import Tick from './Tick'

const CHECK_EVERY = 30 * 60 * 1000 // also checks on launch and whenever the app comes back to the foreground

/** After a Netlify deploy: "New version available" + Update button. Never reloads on its own. */
export default function UpdatePrompt() {
  const [updating, setUpdating] = useState(false)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => registration.update().catch(() => {})
      setInterval(check, CHECK_EVERY)
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
    },
  })

  return (
    <AnimatePresence>
      {needRefresh && (
        <motion.div className="update-banner" role="status" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -60, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 28 }}>
          <Sparkles size={18} aria-hidden="true" />
          <span>
            <strong>New version available</strong>
            <small>Update when you're ready, nothing you've typed is lost until then.</small>
          </span>
          <button className="btn btn-primary small" disabled={updating} onClick={() => { setUpdating(true); updateServiceWorker(true) }}>
            <RefreshCw size={15} className={updating ? 'spin' : ''} /> Update
            <Tick />
          </button>
          <button className="icon-btn small" onClick={() => setNeedRefresh(false)} aria-label="Later">
            ✕
            <Tick />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
