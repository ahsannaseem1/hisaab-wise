import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, Home, Plus, UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { useData } from '../context/DataContext'
import Orb from '../ui/Orb'
import { RefreshPill } from './BrandLoader'
import { LogoMark } from './Logo'
import PasskeyOffer from './PasskeyOffer'
import Tick from './Tick'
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
              {active && <motion.span layoutId="dock-active" className="dock-active" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
              <t.Icon size={22} strokeWidth={1.9} />
              <Tick />
            </button>
          )
        })}
      </nav>
      <motion.button type="button" whileTap={{ scale: 0.9 }} className="dock-ai" aria-label="Ask Hisaab AI" onClick={() => navigate('/ai')}>
        <Orb size={60} />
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
  const pull = usePullToRefresh(refresh)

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

  return (
    <div className={`app ${dock ? 'with-dock' : ''}`}>
      {/* Pull-to-refresh indicator: follows the finger, spins once released */}
      <div className="ptr" style={{ transform: `translate(-50%, ${pull.offset - 56}px)`, opacity: Math.min(1, pull.offset / 60) }} aria-hidden="true">
        <span style={{ transform: `rotate(${pull.offset * 4}deg)`, display: 'grid' }}>
          <LogoMark size={30} />
        </span>
      </div>
      <AnimatePresence>{refreshing && <RefreshPill />}</AnimatePresence>
      <PasskeyOffer />
      {/* New screen fades/slides in at once; no exit animation to wait on. */}
      <motion.div key={path} className="route" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
        {outlet}
      </motion.div>
      {dock && <Dock path={path} />}
    </div>
  )
}
