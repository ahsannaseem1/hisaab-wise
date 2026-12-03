import { AnimatePresence, motion } from 'framer-motion'
import { Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useData } from '../context/DataContext'
import { readPref, writePref } from '../lib/storage'
import Tick from './Tick'

const KEY = 'pl:readdTipDone' // device setting

// An iPhone Home Screen app added before this update still uses the old full-screen status bar,
// which iOS 26.1+ covers with a dark band. Those installs still have a top safe-area inset; new ones
// don't (the page starts below the status bar). iOS only reads the setting when the icon is added.
function oldIphoneInstall() {
  const standalone = window.navigator.standalone === true
  const strip = document.querySelector('.status-strip')
  return standalone && strip && strip.offsetHeight - 11 > 20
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
