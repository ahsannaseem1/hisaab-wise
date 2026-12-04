import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, Home, Plus, UserRound } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType, useOutlet } from 'react-router-dom'
import { useData } from '../context/DataContext'
import Orb from '../ui/Orb'
import { RefreshPill } from './BrandLoader'
import PasskeyOffer from './PasskeyOffer'
import Tick from './Tick'
import UndoToast from './UndoToast'
import usePullToRefresh from './usePullToRefresh'

// Screens that show the floating tab bar (the rest are full-screen flows with a back button).
const TABS = [
  { to: '/', label: 'Home', Icon: Home },
  { to: '/insights', label: 'Insights', Icon: BarChart3 },
  { to: '/add', label: 'Add', Icon: Plus },
  { to: '/profile', label: 'Profile', Icon: UserRound },
]
const DOCK_ROUTES = ['/', '/insights', '/profile']
// Screens with a dark top (the camera): the browser / Android status bar turns dark there too.
const DARK_TOP = ['/scan']

function Dock({ path }) {
  const navigate = useNavigate()
  return (
    <div className="dock-wrap">
      <nav className="dock" aria-label="Main">
        {TABS.map((t) => {
          const active = t.to === path
          return (
            <button
              key={t.to}
              type="button"
              role="link"
              aria-current={active ? 'page' : undefined}
              aria-label={t.label}
              className={`dock-btn ${active ? 'on' : ''}`}
              onClick={() => (t.to === path ? window.scrollTo({ top: 0, behavior: 'smooth' }) : navigate(t.to))}
            >
              {active && (
                // a glass lens that slides between tabs with a liquid stretch
                <motion.span layoutId="dock-active" className="dock-active" initial={{ scaleX: 1.35, scaleY: 0.85 }} animate={{ scaleX: 1, scaleY: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }} />
              )}
              <t.Icon size={22} strokeWidth={1.9} />
              <Tick />
            </button>
          )
        })}
      </nav>
      <motion.button type="button" whileTap={{ scale: 0.9 }} className="dock-ai" aria-label="Ask Hisaab AI" onClick={() => navigate('/ai')}>
        <motion.span layoutId="ai-orb" style={{ display: 'grid' }}>
          <Orb size={58} />
        </motion.span>
        <Tick />
      </motion.button>
    </div>
  )
}

export default function Layout() {
  const location = useLocation()
  const outlet = useOutlet()
  const { refresh, refreshing } = useData()
  const path = location.pathname
  const dock = DOCK_ROUTES.includes(path)
  const navType = useNavigationType()
  const prev = useRef(path)
  const canPull = path === '/' || path === '/transactions'
  const pull = usePullToRefresh(canPull ? refresh : () => {})

  useEffect(() => {
    if (!DARK_TOP.includes(path)) return
    const metas = [...document.querySelectorAll('meta[name="theme-color"]')]
    const before = metas.map((m) => m.content)
    metas.forEach((m) => m.setAttribute('content', '#0b0b0c'))
    return () => metas.forEach((m, i) => m.setAttribute('content', before[i]))
  }, [path])
  // a new screen starts at the top
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])

  // iOS-style: going deeper slides in from the right, going back from the left, tab switches fade
  const tabSwitch = DOCK_ROUTES.includes(path) && DOCK_ROUTES.includes(prev.current)
  const enter = tabSwitch ? { opacity: 0, y: 8 } : navType === 'POP' ? { opacity: 0.4, x: -60 } : { opacity: 0.4, x: 80 }
  useEffect(() => {
    prev.current = path
  }, [path])

  return (
    <div className={`app ${dock ? 'with-dock' : ''}`}>
      {/* Pull-to-refresh indicator: follows the finger, spins once released */}
      {canPull && (
        <div className="ptr" style={{ transform: `translate(-50%, ${pull.offset - 56}px) scale(${0.6 + Math.min(1, pull.offset / 70) * 0.4})`, opacity: Math.min(1, pull.offset / 60) }} aria-hidden="true">
          <Orb size={34} state={pull.offset > 60 ? 'listening' : 'idle'} />
        </div>
      )}
      <AnimatePresence>{refreshing && <RefreshPill />}</AnimatePresence>
      <PasskeyOffer />
      {/* New screen fades/slides in at once; no exit animation to wait on. */}
      <motion.div key={path} className="route" initial={enter} animate={{ opacity: 1, x: 0, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.8 }}>
        {outlet}
      </motion.div>
      <UndoToast />
      {dock && <Dock path={path} />}
    </div>
  )
}
