import { Check, Play } from 'lucide-react'
import { useState } from 'react'
import { SOUND_EVENTS, chooseSound, chosenSound, play } from '../lib/sound'
import Tick from './Tick'

/** Settings → Sound lab: tap an option to hear it; the last one you tap is kept. */
export default function SoundLab() {
  const [picked, setPicked] = useState(() => Object.fromEntries(Object.keys(SOUND_EVENTS).map((ev) => [ev, chosenSound(ev)])))
  const pick = (ev, id) => {
    chooseSound(ev, id)
    setPicked((p) => ({ ...p, [ev]: id }))
    play(ev, id, true)
  }
  return (
    <div className="soundlab">
      <p className="hint">Tap a sound to hear it. The one you tap last is used.</p>
      {Object.entries(SOUND_EVENTS).map(([ev, { label, options }]) => (
        <div key={ev} className="soundlab-row">
          <span className="soundlab-label">{label}</span>
          <div className="soundlab-options" role="radiogroup" aria-label={label}>
            {[...Object.entries(options).map(([id, [name]]) => [id, name]), ['off', 'Off']].map(([id, name]) => (
              <button key={id} type="button" role="radio" aria-checked={picked[ev] === id} data-no-sound className={`chip soundlab-chip ${picked[ev] === id ? 'on' : ''}`} onClick={() => pick(ev, id)}>
                {picked[ev] === id ? <Check size={13} /> : id !== 'off' ? <Play size={12} /> : null} {name}
                <Tick />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
