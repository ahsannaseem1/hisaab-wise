import { createContext, useContext, useEffect, useState } from 'react'
import { readPref, writePref } from '../lib/storage'
import { PREFS_EVENT } from '../lib/userPrefs'

const ThemeCtx = createContext(null)

// One brand, two modes: white & purple (default for everyone) and black & purple (dark mode).
// Older saved colour themes (Sky, Navy …) are simply ignored; a saved light/dark choice is kept.
const valid = (t) => (t === 'dark' ? 'dark' : 'light')

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => valid(readPref('pl:theme', null)))

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    delete root.dataset.palette
    // Browser / Android status bar: the page colour
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
    if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg))
    if (readPref('pl:theme', null) !== theme) writePref('pl:theme', theme)
  }, [theme])

  // when someone signs in / out, switch to their light/dark choice
  useEffect(() => {
    const on = () => setTheme(valid(readPref('pl:theme', null)))
    window.addEventListener(PREFS_EVENT, on)
    return () => window.removeEventListener(PREFS_EVENT, on)
  }, [])

  const toggle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeCtx)
