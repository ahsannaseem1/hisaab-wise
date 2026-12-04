import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, BellOff, Briefcase, CheckCheck, Trophy, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOpenAI } from '../components/Layout'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { todayISO } from '../lib/format'
import { buildNotifications, markRead, useReadIds } from '../lib/notify'
import useUserName from '../lib/useUserName'
import Orb from '../ui/Orb'
import { BackBtn, Chips, Empty, IconTile, RoundBtn, Screen, TopBar, rise } from '../ui/kit'

const ICONS = { warning: AlertTriangle, income: Briefcase, bill: Zap, goal: Trophy }
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'alert', label: 'Alerts' },
  { value: 'ai', label: 'AI Insights' },
  { value: 'payment', label: 'Payments' },
]

function ago(when) {
  const d = new Date(when)
  const mins = Math.round((Date.now() - d.getTime()) / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  if (mins < 60 * 24 && d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (mins < 60 * 48) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export default function Notifications() {
  const data = useData()
  const navigate = useNavigate()
  const openAI = useOpenAI()
  const name = useUserName().split(' ')[0]
  const read = useReadIds()
  const [filter, setFilter] = useState('all')
  const all = useMemo(() => buildNotifications(data, { name: name === 'Guest' ? '' : name }), [data, name])
  const list = filter === 'all' ? all : all.filter((n) => n.kind === filter)
  const today = todayISO()
  const groups = [
    ['Today', list.filter((n) => String(n.when).slice(0, 10) >= today)],
    ['Earlier', list.filter((n) => String(n.when).slice(0, 10) < today)],
  ].filter(([, l]) => l.length)

  const open = (n) => {
    markRead([n.id])
    if (n.to) navigate(n.to)
  }

  return (
    <Screen variant="soft" className="pg-mid">
      <TopBar left={<BackBtn />} title="Notifications" right={<RoundBtn icon={CheckCheck} label="Mark all as read" onClick={() => markRead(all.map((n) => n.id))} />} />
      <Chips items={FILTERS} value={filter} onChange={setFilter} label="Filter notifications" />
      {groups.length === 0 ? (
        <section className="card">
          <Empty icon={BellOff} title="All quiet" text="Budget alerts, income, bills and goal milestones will show up here." />
        </section>
      ) : (
        groups.map(([label, items]) => (
          <section key={label} className="notif-group">
            <h3 className="day-head">{label}</h3>
            <AnimatePresence initial={false}>
              {items.map((n, i) =>
                n.kind === 'ai' ? (
                  <motion.div key={n.id} className="ai-card notif-ai" {...rise(i)}>
                    <span className="ink-sheen" aria-hidden="true" />
                    <div className="notif-ai-row">
                      <span className="notif-ai-orb">
                        <Orb size={40} />
                      </span>
                      <div className="grow">
                        <div className="notif-title">
                          <strong>{n.title}</strong>
                          <span className="notif-time">
                            {ago(n.when)} {!read.has(n.id) && <i className="unread-dot" aria-label="unread" />}
                          </span>
                        </div>
                        <p>{n.text}</p>
                        <div className="ai-actions">
                          <button
                            type="button"
                            className="btn btn-primary small"
                            onClick={() => {
                              markRead([n.id])
                              openAI(n.ask)
                            }}
                          >
                            Show me
                            <Tick />
                          </button>
                          <button type="button" className="btn small later-btn" onClick={() => markRead([n.id])}>
                            Later
                            <Tick />
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.button key={n.id} type="button" className={`notif ${read.has(n.id) ? 'read' : ''}`} onClick={() => open(n)} {...rise(i)}>
                    <IconTile Icon={ICONS[n.icon] || AlertTriangle} tone={n.tone} />
                    <span className="grow">
                      <span className="notif-title">
                        <strong>{n.title}</strong>
                        <span className="notif-time">
                          {ago(n.when)} {!read.has(n.id) && <i className="unread-dot" aria-label="unread" />}
                        </span>
                      </span>
                      <span className="notif-text">{n.text}</span>
                    </span>
                    <Tick />
                  </motion.button>
                ),
              )}
            </AnimatePresence>
          </section>
        ))
      )}
    </Screen>
  )
}
