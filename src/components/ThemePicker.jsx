import { Check } from 'lucide-react'
import { PALETTES, useTheme } from '../context/ThemeContext'
import Tick from './Tick'

// Mini previews: page colour, balance-card colour, accent (light / dark). Mirrors the palettes in index.css.
const SWATCH = {
  sky: { light: ['#ffffff', '#141414', '#2480b0', '#f4f4f4'], dark: ['#0b0d10', '#1d2126', '#3d9bd0', '#181c21'] },
  violet: { light: ['#f5f5fb', 'linear-gradient(135deg, #6d5dfc, #9a4fe6 55%, #c04bd8)', '#6d5dfc', '#ffffff'], dark: ['#0c0c16', 'linear-gradient(135deg, #6d5dfc, #9a4fe6 55%, #c04bd8)', '#8b7dff', '#15151f'] },
  graphite: { light: ['#f4f4f5', '#232326', '#18181b', '#ffffff'], dark: ['#0b0b0c', '#323237', '#e4e4e7', '#161618'] },
  navy: { light: ['#f3f5f9', '#123063', '#1f4fb8', '#ffffff'], dark: ['#0a1020', '#1c3a70', '#82a8f5', '#111a2e'] },
  evergreen: { light: ['#f4f5f1', '#184a33', '#1d6b47', '#ffffff'], dark: ['#0b120e', '#1f5a3f', '#6cc79a', '#131d17'] },
  sand: { light: ['#f6f3ee', '#9a4523', '#a94e27', '#fffdfa'], dark: ['#14110e', '#8a3e1f', '#e39467', '#1e1915'] },
}

/** Settings → Theme: pick a colour palette (each has a light and a dark version). */
export default function ThemePicker() {
  const { theme, palette, setPalette } = useTheme()
  return (
    <div className="theme-picker" role="radiogroup" aria-label="Theme">
      {PALETTES.map((p) => {
        const [bg, card, accent, surface] = SWATCH[p.id][theme === 'dark' ? 'dark' : 'light']
        const on = palette === p.id
        return (
          <button key={p.id} type="button" role="radio" aria-checked={on} className={`theme-option ${on ? 'on' : ''}`} onClick={() => setPalette(p.id)}>
            <span className="theme-preview" style={{ background: bg }} aria-hidden="true">
              <span className="tp-card" style={{ background: card }} />
              <span className="tp-row" style={{ background: surface }}>
                <span className="tp-dot" style={{ background: accent }} />
                <span className="tp-line" />
              </span>
              {on && (
                <span className="tp-check" style={{ background: accent, color: surface }}>
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </span>
            <span className="theme-name">{p.name}</span>
            <span className="theme-note">{p.note}</span>
            <Tick />
          </button>
        )
      })}
    </div>
  )
}
