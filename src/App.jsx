import { MotionConfig } from 'framer-motion'
import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { EntrySheetProvider } from './components/EntrySheet'
import BrandLoader from './components/BrandLoader'
import Celebration from './components/Celebration'
import Layout from './components/Layout'
import UpdatePrompt from './components/UpdatePrompt'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { ThemeProvider, useTheme } from './context/ThemeContext'
import { isConfigured } from './lib/supabase'
import Loans from './pages/Loans'
import Login from './pages/Login'
import Overview from './pages/Overview'
import Settings from './pages/Settings'

// Charts (recharts) are heavy – only download them when Insights is opened.
const loadInsights = () => import('./pages/Insights')
const Insights = lazy(loadInsights)
// Fetch it in the background shortly after start-up, so tapping Insights never waits on a download.
// (waits a few seconds first, so parsing the chart library never competes with your first taps)
if (typeof window !== 'undefined') setTimeout(() => (window.requestIdleCallback || ((f) => f()))(() => loadInsights().catch(() => {})), 4000) // offline: it's in the app cache anyway

function Splash() {
  return (
    <div className="splash">
      <BrandLoader size={64} />
    </div>
  )
}

function SetupNeeded() {
  return (
    <div className="splash">
      <div className="card setup">
        <h1>Almost there</h1>
        <p>
          Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in a <code>.env</code> file (locally) or in Netlify → Site configuration → Environment variables, then rebuild.
        </p>
      </div>
    </div>
  )
}

function Gate() {
  const { session, ready } = useAuth()
  if (!ready) return <Splash />
  if (!session) return <Login />
  return (
    <DataProvider>
      <EntrySheetProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Overview />} />
            <Route
              path="insights"
              element={
                <Suspense fallback={<div className="page"><div className="skeleton" style={{ height: 240 }} /></div>}>
                  <Insights />
                </Suspense>
              }
            />
            <Route path="loans" element={<Loans />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </EntrySheetProvider>
    </DataProvider>
  )
}

function Toasts() {
  const { theme } = useTheme()
  return <Toaster theme={theme} position="top-center" richColors closeButton toastOptions={{ className: 'toast' }} />
}

/** Page background behind the Dynamic Island + a veil that appears only when content scrolls under it. */
function TopEdge() {
  useEffect(() => {
    let raf = 0
    let on = null
    const check = () => {
      raf = 0
      const next = window.scrollY > 6
      if (next !== on) document.documentElement.classList.toggle('scrolled', (on = next))
    }
    const onScroll = () => raf || (raf = requestAnimationFrame(check))
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [])
  return (
<div className="status-strip" aria-hidden="true" />
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <Toasts />
        <TopEdge />
        <UpdatePrompt />
        <Celebration />
        {isConfigured ? (
          <AuthProvider>
            <BrowserRouter>
              <Gate />
            </BrowserRouter>
          </AuthProvider>
        ) : (
          <SetupNeeded />
        )}
      </MotionConfig>
    </ThemeProvider>
  )
}
