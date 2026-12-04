import { motion } from 'framer-motion'
import { Bell, ChevronRight, CircleHelp, Coins, CreditCard, FileSpreadsheet, HandCoins, LogOut, Palette, Pencil, PiggyBank, RefreshCw, Settings, ShieldCheck, Sparkles, Tags, UserRound, Volume2, Wallet } from 'lucide-react'
import { createElement, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { CURRENCIES } from '../components/CurrencyPicker'
import Tick from '../components/Tick'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { displayName, initials } from '../lib/auth'
import { getCurrency } from '../lib/format'
import { goalStats } from '../lib/insights'
import { allMethods } from '../lib/payments'
import useUserName from '../lib/useUserName'
import { InkTile } from '../ui/InkCard'
import { RoundBtn, Screen, TopBar, rise } from '../ui/kit'

function Row({ icon, label, value, onClick, danger, disabled }) {
  return (
    <button type="button" className={`menu-row ${danger ? 'danger' : ''}`} onClick={onClick} disabled={disabled}>
      <span className={`menu-icon ${danger ? 'danger' : ''}`}>{createElement(icon, { size: 19, strokeWidth: 1.8 })}</span>
      <span className="grow">{label}</span>
      {value && <span className="menu-value">{value}</span>}
      {!danger && <ChevronRight size={18} className="muted" />}
      <Tick />
    </button>
  )
}

export default function Profile() {
  const { user, signOut, isGuest } = useAuth()
  const { summary, goals, goal_contributions, pending, refresh, refreshing } = useData()
  const navigate = useNavigate()
  const name = useUserName()
  const g = useMemo(() => goalStats(goals, goal_contributions), [goals, goal_contributions])
  const go = (s) => navigate(`/profile/${s}`)
  const card = allMethods('expense').filter((m) => !m.hidden).length

  const logout = () => {
    if (pending && !window.confirm(`${pending} change${pending > 1 ? 's' : ''} made offline ${pending > 1 ? 'have' : 'has'} not synced yet. They stay on this phone and sync the next time you sign in here. Sign out anyway?`)) return
    signOut()
  }

  return (
    <Screen variant="sky" className="pg-profile">
      <TopBar title="Profile" right={<RoundBtn icon={Settings} label="Appearance" onClick={() => go('appearance')} className="glass" />} />
      <div className="profile-cols">
      <div className="profile-left">
      <motion.div className="profile-head" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <button type="button" className="avatar-xl" onClick={() => go('personal')} aria-label="Edit personal information">
          <span>{initials(name) || '?'}</span>
          <span className="avatar-edit">
            <Pencil size={13} />
          </span>
          <Tick />
        </button>
        <h2>{name}</h2>
        <p className="muted">{isGuest ? 'Guest · sample data, nothing is saved' : `@${displayName(user?.email)}`}</p>
      </motion.div>
      <div className="ink-card profile-ink">
        <div className="ink-tiles">
          <InkTile icon={PiggyBank} label="Total saved" value={g.saved} tone="income" onClick={() => navigate('/goals')} />
          <InkTile icon={Wallet} label="Balance" value={summary.balance} tone="expense" onClick={() => navigate('/')} />
        </div>
      </div>

      </div>
      <div className="profile-right">
      <motion.section className="menu-group" {...rise(1)}>
        <Row icon={UserRound} label="Personal information" onClick={() => go('personal')} />
        <Row icon={CreditCard} label="Payment methods" value={`${card} active`} onClick={() => go('payments')} />
        <Row icon={Bell} label="Notifications" value="On" onClick={() => go('notifications')} />
        <Row icon={ShieldCheck} label="Security & Face ID" onClick={() => go('security')} />
        <Row icon={Sparkles} label="Hisaab AI preferences" onClick={() => go('ai')} />
        <Row icon={CircleHelp} label="Help & Support" onClick={() => go('help')} />
      </motion.section>

      <motion.section className="menu-group" {...rise(2)}>
        <Row icon={HandCoins} label="Loans" onClick={() => navigate('/loans')} />
        <Row icon={Tags} label="Categories & budgets" onClick={() => go('categories')} />
        <Row icon={Palette} label="Appearance" value="Theme, dark mode" onClick={() => go('appearance')} />
        <Row icon={Volume2} label="Sounds & haptics" onClick={() => go('sounds')} />
        <Row icon={FileSpreadsheet} label="Import from Excel" onClick={() => go('import')} />
        <Row
          icon={RefreshCw}
          label={refreshing ? 'Syncing…' : 'Sync now'}
          value={isGuest ? 'Off in demo' : pending ? `${pending} waiting` : ''}
          disabled={refreshing}
          onClick={() => (isGuest ? toast('Sync is turned off in the demo', { description: 'Guest data stays in this tab and is never saved.' }) : refresh())}
        />
        <Row icon={Coins} label="Currency" value={`${CURRENCIES.find((c) => c.symbol === getCurrency())?.flag || '💱'} ${getCurrency()}`} onClick={() => go('currency')} />
      </motion.section>

      <motion.section className="menu-group" {...rise(3)}>
        <Row icon={LogOut} label={isGuest ? 'Exit guest mode' : 'Log out'} danger onClick={logout} />
      </motion.section>
      <p className="private-note">Private app · accounts are created by the owner only</p>
      </div>
      </div>
    </Screen>
  )
}
