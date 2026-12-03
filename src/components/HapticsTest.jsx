import { Check, Vibrate } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { HAPTIC_METHODS, haptic } from '../lib/haptics'
import { readPref, writePref } from '../lib/storage'

const iosVersion = () => {
  const m = navigator.userAgent.match(/OS (\d+)_(\d+)/)
  return /iPhone|iPad|iPod/.test(navigator.userAgent) && m ? `${m[1]}.${m[2]}` : null
}
const installed = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches

/** Settings → Haptics: find the method that ticks on this phone and keep it. */
export default function HapticsTest() {
  const [chosen, setChosen] = useState(() => readPref('pl:hapticMethod', 'head'))
  const ios = iosVersion()
  const choose = (m) => {
    writePref('pl:hapticMethod', m)
    setChosen(m)
    haptic(m === 'pointer' ? 'head' : m)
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
      <p className="hint">Tap each test. Choose the one you feel a tick on.</p>
      <ul className="haptics-methods">
        {Object.entries(HAPTIC_METHODS).map(([m, label]) => (
          <li key={m}>
            <button data-no-haptic className="btn btn-ghost small" onClick={() => haptic(m === 'pointer' ? 'head' : m)} onPointerDown={(e) => m === 'pointer' && e.pointerType === 'touch' && haptic('head')}>
              Test
            </button>
            <span className="grow">{label}</span>
            <button data-no-haptic className={`btn small ${chosen === m ? 'btn-primary' : 'btn-ghost'}`} onClick={() => choose(m)} aria-pressed={chosen === m}>
              {chosen === m ? <Check size={15} /> : null} {chosen === m ? 'In use' : 'Use this'}
            </button>
          </li>
        ))}
        <li>
          <input type="checkbox" switch="" className="haptic-test-switch" aria-label="Real iPhone switch" />
          <span className="grow">Real iPhone switch: if flipping this doesn't tick, your phone blocks haptics for web apps</span>
        </li>
      </ul>
    </div>
  )
}
