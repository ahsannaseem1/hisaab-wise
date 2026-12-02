import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, HandCoins, LayoutDashboard, LogOut, Moon, Plus, Settings, Sun } from 'lucide-react'
import { NavLink, useLocation, useOutlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { RefreshPill } from './BrandLoader'
import { Avatar } from './Greeting'
import PasskeyOffer from './PasskeyOffer'
import { useEntrySheet } from './EntrySheet'
import { useData } from '../context/DataContext'
import usePullToRefresh from './usePullToRefresh'
import { LogoMark } from './Logo'
import Logo from './Logo'

const NAV = [
  { to: '/', label: 'Overview', Icon: LayoutDashboard },
  { to: '/insights', label: 'Insights', Icon: BarChart3 },
  { to: '/loans', label: 'Loans', Icon: HandCoins },
  { to: '/settings', label: 'Settings', Icon: Settings },
]

export function ThemeToggle() {
  const { theme, toggle } = useTheme()
  return (
    <motion.button whileTap={{ scale: 0.85 }} className="icon-btn" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ rotate: -90, opacity: 0, scale: 0.5 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 90, opacity: 0, scale: 0.5 }}
          transition={{ duration: 0.25 }}
          style={{ display: 'grid' }}
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  )
}

function Brand() {
  return (
    <div className="brand">
      <Logo size={34} />
    </div>
  )
}

export default function Layout() {
  const location = useLocation()
  const outlet = useOutlet()
  const { signOut } = useAuth()
  const { open } = useEntrySheet()
  const { refresh, refreshing } = useData()
  const current = NAV.find((n) => n.to === location.pathname)
  const pull = usePullToRefresh(refresh)

  // Tapping Overview always reloads the latest data (with loader) and scrolls to the top.
  const onNav = (to) => {
    if (to !== '/') return
    window.scrollTo({ top: 0, behavior: 'smooth' })
    refresh()
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav>
          {NAV.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end className="side-link" onClick={() => onNav(to)}>
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="side-active" className="side-active" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  <Icon size={20} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="btn btn-primary" onClick={() => open('expenses')}>
          <Plus size={18} /> Add entry
        </motion.button>
        <div className="sidebar-foot">
          <ThemeToggle />
          <button className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut size={20} />
          </button>
        </div>
      </aside>

      <header className="topbar">
        <Brand />
        <span className="topbar-title">{current?.label}</span>
        <div className="topbar-right">
          <ThemeToggle />
          <Avatar size={36} />
        </div>
      </header>

      {/* Pull-to-refresh indicator: follows the finger, spins once released */}
      <div className="ptr" style={{ transform: `translate(-50%, ${pull.offset - 56}px)`, opacity: Math.min(1, pull.offset / 60) }} aria-hidden="true">
        <span style={{ transform: `rotate(${pull.offset * 4}deg)`, display: 'grid' }}>
          <LogoMark size={30} />
        </span>
      </div>
      <AnimatePresence>{refreshing && <RefreshPill />}</AnimatePresence>
      <PasskeyOffer />

      <main className="main">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 16, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>

      <motion.button
        className="fab"
        onClick={() => open('expenses')}
        aria-label="Add entry"
        initial={{ scale: 0, rotate: -90 }}
        animate={{ scale: 1, rotate: 0 }}
        whileTap={{ scale: 0.88 }}
        transition={{ type: 'spring', stiffness: 380, damping: 20, delay: 0.2 }}
      >
        <Plus size={28} strokeWidth={2.5} />
      </motion.button>

      <nav className="tabbar">
        {NAV.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end className="tab" onClick={() => onNav(to)}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="tab-active" className="tab-active" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <Icon size={21} />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
