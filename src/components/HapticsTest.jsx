import { Check, Vibrate } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { HAPTIC_METHODS, METHOD_KEY, currentMethod, installHaptics } from '../lib/haptics'
import { writePref } from '../lib/storage'

const iosVersion = () => {
  const m = navigator.userAgent.match(/OS (\d+)_(\d+)/)
  return /iPhone|iPad|iPod/.test(navigator.userAgent) && m ? `${m[1]}.${m[2]}` : null
}
const installed = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches
// Each method gets its own test switch, styled the way that method hides it.
const TEST_SWITCH = { tapHidden: 'haptic-test-hidden', tap: 'haptic-test-visible' }

/** Settings → Haptics: compare the two methods on this phone and keep the better one. */
export default function HapticsTest() {
  const [chosen, setChosen] = useState(currentMethod)
  const ios = iosVersion()

  const choose = (m) => {
    writePref(METHOD_KEY, m)
    setChosen(m)
    installHaptics() // restyles the shared switch right away
    toast.success('Haptics method saved', { description: HAPTIC_METHODS[m] })
  }

  return (
    <div className="haptics-test">
      <input type="checkbox" switch="" id="haptic-test-hidden" className="haptic-sw-hidden" tabIndex={-1} aria-hidden="true" />
      <input type="checkbox" switch="" id="haptic-test-visible" className="haptic-sw-visible" tabIndex={-1} aria-hidden="true" />
      <div className="settings-row static">
        <Vibrate size={20} />
        <span className="grow">
          <strong>Haptics</strong>
          <small className="muted">
            {ios ? `iOS ${ios}` : 'Not an iPhone'} · {installed() ? 'Home Screen app' : 'browser'} · v{__APP_VERSION__}
            {ios && parseFloat(ios) < 18 ? ' · needs iOS 18 or later' : ''}
          </small>
        </span>
      </div>
      <p className="hint">Every button ticks using the method marked “In use”. Tap “Test” several times on each to compare.</p>
      <ul className="haptics-methods">
        {Object.entries(HAPTIC_METHODS).map(([m, label]) => (
          <li key={m}>
            <label htmlFor={TEST_SWITCH[m]} className="btn btn-ghost small" data-no-haptic>
              Test
            </label>
            <span className="grow">{label}</span>
            <button data-no-haptic className={`btn small ${chosen === m ? 'btn-primary' : 'btn-ghost'}`} onClick={() => choose(m)} aria-pressed={chosen === m}>
              {chosen === m ? <Check size={15} /> : null} {chosen === m ? 'In use' : 'Use this'}
            </button>
          </li>
        ))}
        <li>
          <input type="checkbox" switch="" className="haptic-test-switch" aria-label="Real iPhone switch" />
          <span className="grow">Real iPhone switch (for comparison)</span>
        </li>
      </ul>
    </div>
  )
}
