import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, Bell, HandCoins, Home, List, PieChart, Plus, Target, UserRound } from 'lucide-react'
import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType, useOutlet } from 'react-router-dom'
import { useData } from '../context/DataContext'
import Orb from '../ui/Orb'
import Logo from './Logo'
import { RefreshPill } from './BrandLoader'
import PasskeyOffer from './PasskeyOffer'
import Tick from './Tick'
import UndoToast from './UndoToast'
import usePullToRefresh from './usePullToRefresh'

const AiChat = lazy(() => import('../pages/Ai'))
const DESKTOP = '(min-width: 1100px)'
const useDesktop = () => {
  const [d, setD] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP)
    const on = () => setD(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return d
}

// Open Hisaab AI: a side panel on computers, the full chat screen on phones and tablets.
const AiCtx = createContext(null)
// eslint-disable-next-line react-refresh/only-export-components
export const useOpenAI = () => useContext(AiCtx)

// Computers: a glass sidebar instead of the floating tab bar.
const SIDE = [
  { to: '/', label: 'Home', Icon: Home },
  { to: '/transactions', label: 'Transactions', Icon: List },
  { to: '/insights', label: 'Insights', Icon: BarChart3 },
  { to: '/budgets', label: 'Budgets', Icon: PieChart },
  { to: '/goals', label: 'Savings goals', Icon: Target },
  { to: '/loans', label: 'Loans', Icon: HandCoins },
  { to: '/notifications', label: 'Notifications', Icon: Bell },
  { to: '/profile', label: 'Profile', Icon: UserRound },
]
function Sidebar({ path, openAI }) {
  const navigate = useNavigate()
  return (
    <aside className="sidebar">
      <div className="side-brand">
        <Logo size={36} />
      </div>
      <button type="button" className="btn-primary-lg side-add" onClick={() => navigate('/add')}>
        <Plus size={19} /> Add transaction
        <Tick />
      </button>
      <nav className="side-nav" aria-label="Main">
        {SIDE.map((t) => {
          const active = t.to === '/' ? path === '/' : path.startsWith(t.to)
          return (
            <button key={t.to} type="button" role="link" aria-current={active ? 'page' : undefined} className={`side-link ${active ? 'on' : ''}`} onClick={() => navigate(t.to)}>
              {active && <motion.span layoutId="side-active" className="side-active" transition={{ type: 'spring', stiffness: 420, damping: 30 }} />}
              <t.Icon size={20} strokeWidth={1.9} />
              <span>{t.label}</span>
              <Tick />
            </button>
          )
        })}
      </nav>
      <button type="button" className="side-ai" onClick={() => openAI()}>
        <Orb size={44} />
        <span>
          <strong>Ask Hisaab AI</strong>
          <small>Private, on this device</small>
        </span>
        <Tick />
      </button>
    </aside>
  )
}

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
  const openAI = useOpenAI()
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
              className={`dock-btn ${active ? 'on' : ''} ${t.to === '/add' ? 'dock-add' : ''}`}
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
      <motion.button type="button" whileTap={{ scale: 0.9 }} className="dock-ai" aria-label="Ask Hisaab AI" onClick={() => openAI()}>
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
  const desktop = useDesktop()
  const navigateTo = useNavigate()
  const [panel, setPanel] = useState(null) // { q, n } while the AI side panel is open
  const openAI = useCallback((q) => (desktop ? setPanel((p) => ({ q, n: (p?.n || 0) + 1 })) : navigateTo(q ? `/ai?q=${encodeURIComponent(q)}` : '/ai')), [desktop, navigateTo])
  useEffect(() => {
    if (!desktop) setPanel(null)
  }, [desktop])

  useEffect(() => {
    if (!DARK_TOP.includes(path)) return
    const metas = [...document.querySelectorAll('meta[name="theme-color"]')]
    const before = metas.map((m) => m.content)
    metas.forEach((m) => m.setAttribute('content', '#0b0b0c'))
    return () => metas.forEach((m, i) => m.setAttribute('content', before[i]))
  }, [path])
  // frosted band behind the clock once the page scrolls
  useEffect(() => {
    let raf = 0
    let on = null
    const check = () => {
      raf = 0
      const next = window.scrollY > 4
      if (next !== on) document.documentElement.classList.toggle('scrolled', (on = next))
    }
    const onScroll = () => raf || (raf = requestAnimationFrame(check))
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
      document.documentElement.classList.remove('scrolled')
    }
  }, [])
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
    <AiCtx.Provider value={openAI}>
    <div className={`app ${dock ? 'with-dock' : ''} ${panel ? 'with-panel' : ''}`}>
      <Sidebar path={path} openAI={openAI} />
      {!DARK_TOP.includes(path) && <div className="status-veil" aria-hidden="true" />}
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
      <AnimatePresence>
        {panel && (
          <motion.aside key="ai-panel" className="ai-side" initial={{ x: '105%' }} animate={{ x: 0 }} exit={{ x: '105%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }} aria-label="Hisaab AI">
            <Suspense fallback={null}>
              <AiChat key={panel.n} panel initialQ={panel.q} onClose={() => setPanel(null)} />
            </Suspense>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
    </AiCtx.Provider>
  )
}
