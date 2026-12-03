import { Check, Vibrate } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { HAPTIC_METHODS, METHOD_KEY, ensureTapSwitch, haptic, installHaptics } from '../lib/haptics'
import { readPref, writePref } from '../lib/storage'

const iosVersion = () => {
  const m = navigator.userAgent.match(/OS (\d+)_(\d+)/)
  return /iPhone|iPad|iPod/.test(navigator.userAgent) && m ? `${m[1]}.${m[2]}` : null
}
const installed = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches
const TAP = { tap: 'haptic-sw', tapHidden: 'haptic-sw-hidden' }

/** Settings → Haptics: find the method that ticks on this phone and keep it. */
export default function HapticsTest() {
  const [chosen, setChosen] = useState(() => readPref(METHOD_KEY, 'tap'))
  const ios = iosVersion()

  useEffect(() => {
    ensureTapSwitch('tap')
    ensureTapSwitch('tapHidden')
  }, [])

  const choose = (m) => {
    writePref(METHOD_KEY, m)
    setChosen(m)
    installHaptics() // apply right away
    toast.success('Haptics method saved', { description: HAPTIC_METHODS[m] })
  }

  return (
    <div className="haptics-test">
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
      <p className="hint">Method 4 is now the default on iPhone. If you don't feel ticks, tap “Test” on each and choose the one that works.</p>
      <ul className="haptics-methods">
        {Object.entries(HAPTIC_METHODS).map(([m, label]) => (
          <li key={m} className={TAP[m] ? 'is-new' : ''}>
            {TAP[m] ? (
              // Your own tap lands on this label and flips the hidden switch – the way iOS allows.
              <label htmlFor={TAP[m]} className="btn btn-ghost small" data-no-haptic>
                Test
              </label>
            ) : (
              <button data-no-haptic className="btn btn-ghost small" onClick={() => haptic(m === 'pointer' ? 'head' : m)}>
                Test
              </button>
            )}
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
