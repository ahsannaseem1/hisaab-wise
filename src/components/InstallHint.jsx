import { AnimatePresence, motion } from 'framer-motion'
import { Share, X } from 'lucide-react'
import { useState } from 'react'
import { readPref, writePref } from '../lib/storage'
import Tick from './Tick'

// iPhone/iPad Safari has no install prompt – explain the steps once, until installed or dismissed.
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

export default function InstallHint() {
  const [show, setShow] = useState(() => isIOS() && !isInstalled() && !readPref('pl:installHintDismissed', false))
  const dismiss = () => {
    writePref('pl:installHintDismissed', true)
    setShow(false)
  }
  // Opens the iPhone share menu; "Add to Home Screen" is in that list (scroll down if needed).
  const openShare = async () => {
    try {
      await navigator.share({ title: 'Hisaab Wise', url: window.location.origin })
    } catch {
      /* closed the menu, or sharing unavailable – the written steps still apply */
    }
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <AnimatePresence>
      {show && (
        <motion.div className="install-hint" role="dialog" aria-label="Install Hisaab Wise" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 28, delay: 0.6 }}>
          <img src="/apple-touch-icon.png" alt="" width="44" height="44" />
          <div>
            <strong>Install Hisaab Wise</strong>
            <span>
              Tap <b>Share</b>, then <b>Add to Home Screen</b>.
            </span>
            <small>No Share button in Safari? Tap ⋯ first.</small>
          </div>
          {canShare && (
            <button className="install-share" onClick={openShare}>
              <Share size={16} /> Share
              <Tick />
            </button>
          )}
          <button className="icon-btn small install-close" onClick={dismiss} aria-label="Dismiss">
            <X size={18} />
            <Tick />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
