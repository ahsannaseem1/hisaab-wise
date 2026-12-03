import { AnimatePresence, motion } from 'framer-motion'
import { Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useData } from '../context/DataContext'
import { readPref, writePref } from '../lib/storage'
import Tick from './Tick'

const KEY = 'pl:readdTip2Done' // device setting (v2: the switch back to full-screen)

// The full-screen top (page behind the clock) only applies to Home Screen apps added after this update –
// iOS reads that setting when the icon is added. Older installs have no top safe-area inset at all.
function oldIphoneInstall() {
  if (window.navigator.standalone !== true) return false
  if (Math.min(screen.width, screen.height) < 375 || Math.max(screen.width, screen.height) < 812) return false // phones without a notch
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;top:0;height:0;padding-top:env(safe-area-inset-top);visibility:hidden'
  document.body.appendChild(probe)
  const inset = probe.offsetHeight
  probe.remove()
  return inset === 0
}

/** One-time tip: re-add the app to the Home Screen to get the full-screen colours. */
export default function ReinstallTip() {
  const { pending } = useData()
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!readPref(KEY, false) && oldIphoneInstall()) setShow(true)
  }, [])
  const done = () => {
    writePref(KEY, true)
    setShow(false)
  }
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div className="reinstall-tip" role="status" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
          <Smartphone size={18} />
          <span>
            <strong>One-time update for your Home Screen app.</strong> To get the full-screen colours behind the clock, remove Hisaab Wise from your Home Screen, then open{' '}
            <b>hisaab-wise.netlify.app</b> in Safari and tap Share → Add to Home Screen.{' '}
            {pending ? <em>First wait until your {pending} offline change{pending > 1 ? 's have' : ' has'} synced.</em> : 'Your data is safe in your account; you may need to sign in again.'}
          </span>
          <button className="icon-btn small" onClick={done} aria-label="Dismiss">
            <X size={16} />
            <Tick />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
