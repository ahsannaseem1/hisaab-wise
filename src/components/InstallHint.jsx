import { AnimatePresence, motion } from 'framer-motion'
import { Share, SquarePlus, X } from 'lucide-react'
import { useState } from 'react'
import { readPref, writePref } from '../lib/storage'

// iPhone/iPad Safari has no install prompt – explain the two taps once, until installed or dismissed.
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

export default function InstallHint() {
  const [show, setShow] = useState(() => isIOS() && !isInstalled() && !readPref('pl:installHintDismissed', false))
  const dismiss = () => {
    writePref('pl:installHintDismissed', true)
    setShow(false)
  }
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="install-hint" role="dialog" aria-label="Install Hisaab Wise" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 28, delay: 0.6 }}>
          <img src="/apple-touch-icon.png" alt="" width="44" height="44" />
          <div>
            <strong>Install Hisaab Wise</strong>
            <span>
              Tap <Share size={15} aria-label="Share" /> then <b>Add to Home Screen</b> <SquarePlus size={15} aria-hidden="true" />
            </span>
          </div>
          <button className="icon-btn small" onClick={dismiss} aria-label="Dismiss">
            <X size={18} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
