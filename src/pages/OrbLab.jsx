import { useState } from 'react'
import Orb from '../ui/Orb'

const TEXT = 'covers both Safari and the app. It has to compare its results: new users and guests keep whatever they’ve already set. A soft whoosh for adding original sounds in the same set. '

/** /orb-lab – compare the AI orb with the reference recording (dark text background, 160 px), all states. */
export default function OrbLab() {
  const [state, setState] = useState('idle')
  return (
    <div className="orb-lab">
      <div className="orb-lab-stage">
        <p className="orb-lab-text">{TEXT.repeat(6)}</p>
        <div className="orb-lab-big">
          <Orb size={160} state={state} />
        </div>
      </div>
      <div className="orb-lab-states">
        {['idle', 'listening', 'thinking', 'responding'].map((s) => (
          <button key={s} type="button" className={`chip ${state === s ? 'on' : ''}`} onClick={() => setState(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="orb-lab-sizes">
        {[26, 40, 56, 96].map((n) => (
          <Orb key={n} size={n} state={state} />
        ))}
      </div>
    </div>
  )
}
