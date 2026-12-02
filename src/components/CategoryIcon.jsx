import { createElement } from 'react'
import { useTheme } from '../context/ThemeContext'
import { iconFor } from '../lib/icons'
import { seriesColor } from '../lib/palette'

export default function CategoryIcon({ icon, color, size = 40, Icon }) {
  const { theme } = useTheme()
  const c = seriesColor(color, theme)
  return (
    <span
      className="cat-icon"
      style={{ width: size, height: size, background: `color-mix(in oklab, ${c} 16%, transparent)`, color: c }}
    >
      {/* Icons are static lucide components looked up by name, not created during render. */}
      {createElement(Icon || iconFor(icon), { size: size * 0.48, strokeWidth: 2.2 })}
    </span>
  )
}
