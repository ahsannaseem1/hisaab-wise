import { createContext, useContext, useEffect, useState } from 'react'
import { readPref, writePref } from '../lib/storage'
import { PREFS_EVENT } from '../lib/userPrefs'

const ThemeCtx = createContext(null)

export const PALETTES = [
  { id: 'sky', name: 'Sky', note: 'Light and airy blue' },
  { id: 'violet', name: 'Violet', note: 'The original' },
  { id: 'graphite', name: 'Graphite', note: 'Neutral and calm' },
  { id: 'navy', name: 'Navy', note: 'Classic banking blue' },
  { id: 'evergreen', name: 'Evergreen', note: 'Ledger green' },
  { id: 'sand', name: 'Sand', note: 'Warm stone and clay' },
]
const validPalette = (p) => (PALETTES.some((x) => x.id === p) ? p : 'sky')

const systemTheme = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => readPref('pl:theme', null) || systemTheme())
  const [palette, setPaletteState] = useState(() => validPalette(readPref('pl:palette', 'sky')))

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.palette = palette
    // Browser / Android status bar: the page colour of this theme
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim() // the ambient background at the top of every screen
    // Safari's bar / Android status bar: the colour at the top of the screen, for the chosen theme
    if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg))
    if (readPref('pl:theme', null) !== theme) writePref('pl:theme', theme)
    if (readPref('pl:palette', 'sky') !== palette) writePref('pl:palette', palette)
  }, [theme, palette])

  // when someone signs in / out, switch to their theme
  useEffect(() => {
    const on = () => {
      setTheme(readPref('pl:theme', null) || systemTheme())
      setPaletteState(validPalette(readPref('pl:palette', 'sky')))
    }
    window.addEventListener(PREFS_EVENT, on)
    return () => window.removeEventListener(PREFS_EVENT, on)
  }, [])

  const toggle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  const setPalette = (p) => setPaletteState(validPalette(p))
  return <ThemeCtx.Provider value={{ theme, toggle, palette, setPalette }}>{children}</ThemeCtx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeCtx)
