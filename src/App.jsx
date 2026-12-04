import { MotionConfig } from 'framer-motion'
import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import Layout from './components/Layout'
import UpdatePrompt from './components/UpdatePrompt'
import Ambient from './ui/Ambient'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { ThemeProvider, useTheme } from './context/ThemeContext'
import { readPref } from './lib/storage'
import { isConfigured } from './lib/supabase'
import AddTx from './pages/AddTx'
import Budgets from './pages/Budgets'
import Goals from './pages/Goals'
import Home from './pages/Home'
import Loans from './pages/Loans'
import Login from './pages/Login'
import Notifications from './pages/Notifications'
import Onboarding, { ONBOARDED_KEY } from './pages/Onboarding'
import Profile from './pages/Profile'
import ProfileSection from './pages/ProfileSection'
import Splash from './pages/Splash'
import Transactions from './pages/Transactions'
import TxAdded from './pages/TxAdded'
import TxDetails from './pages/TxDetails'

// Heavy screens load on demand: charts (Insights), the assistant, the camera + text reader (Scan).
const loadInsights = () => import('./pages/Insights')
const Insights = lazy(loadInsights)
const Ai = lazy(() => import('./pages/Ai'))
const Scan = lazy(() => import('./pages/Scan'))
const OrbLab = lazy(() => import('./pages/OrbLab'))
// Fetch Insights in the background shortly after start-up, so tapping it never waits on a download.
if (typeof window !== 'undefined') setTimeout(() => (window.requestIdleCallback || ((f) => f()))(() => loadInsights().catch(() => {})), 4000) // offline: it's in the app cache anyway

const lazyPage = (el) => <Suspense fallback={<div className="screen screen-soft"><div className="screen-in"><span className="bone hero-bone" /></div></div>}>{el}</Suspense>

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

/** Signed out: first launch → onboarding; then the login screen at "/", so signing in lands on Home. */
function SignedOut() {
  const location = useLocation()
  const navigate = useNavigate()
  const [onboarded, setOnboarded] = useState(() => readPref(ONBOARDED_KEY, false) === true)
  useEffect(() => {
    if (location.pathname !== '/') navigate('/', { replace: true })
  }, [location.pathname, navigate])
  if (!onboarded) return <Onboarding onDone={() => setOnboarded(true)} />
  return <Login />
}

const SPLASH_SEEN = 'hw:splash' // once per app launch (this tab)
function useSplash() {
  const [done, setDone] = useState(() => {
    try {
      return sessionStorage.getItem(SPLASH_SEEN) === '1'
    } catch {
      return true
    }
  })
  useEffect(() => {
    if (done) return
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_SEEN, '1')
      } catch {
        /* ignore */
      }
      setDone(true)
    }, 1500)
    return () => clearTimeout(t)
  }, [done])
  return done
}

function Gate() {
  const { session, ready } = useAuth()
  const splashDone = useSplash()
  if (typeof window !== 'undefined' && window.location.pathname === '/orb-lab') return lazyPage(<OrbLab />)
  if (!ready || !splashDone) return <Splash />
  if (!session) return <SignedOut />
  return (
    <DataProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="t/:type/:id" element={<TxDetails />} />
          <Route path="add" element={<AddTx />} />
          <Route path="added" element={<TxAdded />} />
          <Route path="insights" element={lazyPage(<Insights />)} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="goals" element={<Goals />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="profile/:section" element={<ProfileSection />} />
          <Route path="loans" element={<Loans />} />
          <Route path="ai" element={lazyPage(<Ai />)} />
          <Route path="scan" element={lazyPage(<Scan />)} />
          <Route path="settings" element={<Navigate to="/profile" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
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
        <Ambient />
        <Toasts />
        <UpdatePrompt />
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
