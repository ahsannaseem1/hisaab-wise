import { MotionConfig, motion } from 'framer-motion'
import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { EntrySheetProvider } from './components/EntrySheet'
import InstallHint from './components/InstallHint'
import Layout from './components/Layout'
import { LogoMark } from './components/Logo'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DataProvider } from './context/DataContext'
import { ThemeProvider, useTheme } from './context/ThemeContext'
import { isConfigured } from './lib/supabase'
import Loans from './pages/Loans'
import Login from './pages/Login'
import Overview from './pages/Overview'
import Settings from './pages/Settings'

// Charts (recharts) are heavy – only download them when Insights is opened.
const Insights = lazy(() => import('./pages/Insights'))

function Splash() {
  return (
    <div className="splash">
      <motion.div className="login-logo" animate={{ scale: [1, 1.12, 1], rotate: [0, 6, 0] }} transition={{ repeat: Infinity, duration: 1.4 }}>
        <LogoMark size={68} />
      </motion.div>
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

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <Toasts />
        <InstallHint />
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
