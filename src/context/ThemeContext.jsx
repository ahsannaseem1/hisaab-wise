import { createContext, useContext, useEffect, useState } from 'react'
import { readPref, writePref } from '../lib/storage'
import { PREFS_EVENT } from '../lib/userPrefs'

const ThemeCtx = createContext(null)

const systemTheme = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => readPref('pl:theme', null) || systemTheme())

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0c0c16' : '#f5f5fb')
    if (readPref('pl:theme', null) !== theme) writePref('pl:theme', theme)
  }, [theme])

  // when someone signs in / out, switch to their theme
  useEffect(() => {
    const on = () => setTheme(readPref('pl:theme', null) || systemTheme())
    window.addEventListener(PREFS_EVENT, on)
    return () => window.removeEventListener(PREFS_EVENT, on)
  }, [])

  const toggle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeCtx)
