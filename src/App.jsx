import { MotionConfig } from 'framer-motion'
import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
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

/** Signed out: show the login screen at "/", so signing in always lands on the dashboard. */
function SignedOut() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (location.pathname !== '/') navigate('/', { replace: true })
  }, [location.pathname, navigate])
  return <Login />
}

function Gate() {
  const { session, ready } = useAuth()
  if (!ready) return <Splash />
  if (!session) return <SignedOut />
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

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <Toasts />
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
