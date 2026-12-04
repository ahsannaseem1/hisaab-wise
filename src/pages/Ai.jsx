import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUp, Check, Copy, History, Pencil, Plus, ScanLine, ThumbsDown, ThumbsUp, TrendingDown, TrendingUp, X } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import Sheet from '../components/Sheet'
import Tick from '../components/Tick'
import { useData } from '../context/DataContext'
import { money } from '../lib/format'
import { answer, clearChat, loadChat, monthsFromNow, saveChat } from '../lib/hisaabAI'
import { sounds } from '../lib/sound'
import { askOnline, moneySummary, onlineOn } from '../lib/onlineAI'
import { readPref } from '../lib/storage'
import useUserName from '../lib/useUserName'
import Money from '../ui/Money'
import Orb from '../ui/Orb'
import { Bar, IconTile, RoundBtn } from '../ui/kit'

const uid = () => Math.random().toString(36).slice(2, 10)

/** **bold**, line breaks, "• " bullets – nothing else (answers are generated on the device) */
function RichText({ text }) {
  const paras = text.split(/\n{2,}/)
  return paras.map((p, i) => (
    <p key={i}>
      {p.split('\n').map((line, j) => (
        <Fragment key={j}>
          {j > 0 && <br />}
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, k) => (part.startsWith('**') && part.endsWith('**') ? <strong key={k}>{part.slice(2, -2)}</strong> : <Fragment key={k}>{part}</Fragment>))}
        </Fragment>
      ))}
    </p>
  ))
}

/** Typewriter: reveals the text word by word (skips when reduced motion / turned off). */
function useTyping(text, on, onDone) {
  const [n, setN] = useState(on ? 0 : text.length)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (!on) {
      setN(text.length)
      return
    }
    let i = 0
    const words = text.split(/(\s+)/)
    let shown = 0
    const t = setInterval(() => {
      i = Math.min(words.length, i + 2)
      shown = words.slice(0, i).join('').length
      setN(shown)
      if (i >= words.length) {
        clearInterval(t)
        done.current?.()
      }
    }, 28)
    return () => clearInterval(t)
  }, [text, on])
  return text.slice(0, n)
}

function Card({ card }) {
  if (card.type === 'spending')
    return (
      <div className="chat-card">
        <small className="muted">{card.title}</small>
        <Money value={card.total} className="money-md" hideable={false} />
        {card.delta !== null && card.delta !== undefined && (
          <span className={`delta-pill ${card.delta <= 0 ? 'good' : 'bad'}`}>
            {card.delta <= 0 ? <TrendingDown size={14} /> : <TrendingUp size={14} />} {Math.abs(Math.round(card.delta * 100))}% {card.delta <= 0 ? 'less' : 'more'} {card.deltaLabel}
          </span>
        )}
        <div className="chat-rows">
          {card.rows.map((r) => (
            <div key={r.name} className="chat-cat">
              <IconTile icon={r.icon} size={40} />
              <span className="grow">
                <span className="chat-cat-top">
                  <span>{r.name}</span>
                  <Money value={r.amount} decimals={false} hideable={false} />
                </span>
                <Bar value={r.pct} hatched />
                <small className="chat-pct">{Math.round(r.pct * 100)}%</small>
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  if (card.type === 'budgets')
    return (
      <div className="chat-card">
        {card.rows.map((r) => (
          <div key={r.name} className="chat-cat">
            <IconTile icon={r.icon} size={40} />
            <span className="grow">
              <span className="chat-cat-top">
                <span>{r.name}</span>
                <span>
                  {money(r.spent)} <span className="muted">/ {money(r.limit)}</span>
                </span>
              </span>
              <Bar value={r.pct} tone={r.level === 'ok' ? 'primary' : 'neg'} />
              <small className={`chat-pct ${r.level === 'ok' ? 'pos' : 'neg'}`}>{r.level === 'over' ? 'Over limit' : r.level === 'near' ? 'Almost over' : 'On track'} · {Math.round(r.pct * 100)}%</small>
            </span>
          </div>
        ))}
      </div>
    )
  if (card.type === 'goals')
    return (
      <div className="chat-card">
        {card.rows.map((r) => (
          <div key={r.name} className="chat-goal">
            <span className="chat-cat-top">
              <strong>{r.name}</strong>
              <span style={{ color: r.color }}>{Math.round(r.pct * 100)}%</span>
            </span>
            <Bar value={r.pct} color={r.color} />
            <small className="muted">
              {money(r.saved)} of {money(r.target)}
            </small>
          </div>
        ))}
      </div>
    )
  if (card.type === 'payments')
    return (
      <div className="chat-card">
        <small className="muted">{card.title}</small>
        {card.rows.map((r) => (
          <div key={r.name} className="chat-pay">
            <span className="chat-cat-top">
              <span>{r.name}</span>
              <span>
                {money(r.amount)} <small className="muted">{Math.round(r.pct * 100)}%</small>
              </span>
            </span>
            <Bar value={r.pct} tone={r.name === 'Not set' ? 'warn' : 'primary'} />
          </div>
        ))}
      </div>
    )
  if (card.type === 'list')
    return (
      <div className="chat-card">
        <small className="muted">{card.title}</small>
        {card.rows.map((r, i) => (
          <div key={i} className="chat-list-row">
            <span className="grow">
              <span>{r.title}</span>
              {r.sub && <small className="muted">{r.sub}</small>}
            </span>
            <strong className={r.positive ? 'pos' : ''}>{money(r.amount)}</strong>
          </div>
        ))}
      </div>
    )
  if (card.type === 'plan')
    return (
      <div className="chat-card">
        <small className="muted">{card.title}</small>
        {card.cols && (
          <div className="chat-plan-row head">
            <span className="grow" />
            {card.cols.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
        )}
        {card.rows.map((r) => (
          <div key={r[0]} className="chat-plan-row">
            <span className="grow">{r[0]}</span>
            <strong>{r[1]}</strong>
            {r[2] && <span className="muted">{r[2]}</span>}
          </div>
        ))}
        {card.total ? (
          <div className="chat-plan-row total">
            <span className="grow">Total</span>
            <strong>{money(card.total)}</strong>
          </div>
        ) : null}
      </div>
    )
  return null
}

function Reply({ msg, animate, onTyped, onAction }) {
  const typed = useTyping(msg.text, animate, onTyped)
  const finished = typed.length >= msg.text.length
  const [vote, setVote] = useState(msg.vote || null)
  return (
    <motion.div className="msg ai" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="msg-who">
        <Orb size={26} /> Hisaab AI
      </div>
      <div className="bubble ai-bubble">
        <RichText text={typed} />
        {finished && (
          <>
            {msg.cards?.map((c, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}>
                <Card card={c} />
              </motion.div>
            ))}
            {msg.after && <RichText text={msg.after} />}
            {msg.actions?.length > 0 && (
              <div className="msg-actions">
                {msg.actions.map((a, i) => (
                  <button key={i} type="button" className={`btn small ${msg.done?.includes(i) ? 'btn-ghost' : 'btn-primary'}`} disabled={msg.done?.includes(i)} onClick={() => onAction(msg, a, i)}>
                    {msg.done?.includes(i) ? <Check size={15} /> : null} {msg.done?.includes(i) ? 'Done' : a.label}
                    <Tick />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {finished && (
        <div className="msg-tools">
          <button
            type="button"
            aria-label="Copy answer"
            onClick={() => {
              navigator.clipboard?.writeText(msg.text + (msg.after ? `\n\n${msg.after}` : '')).then(() => toast.success('Copied'))
            }}
          >
            <Copy size={17} />
            <Tick />
          </button>
          <button type="button" aria-label="Good answer" aria-pressed={vote === 'up'} className={vote === 'up' ? 'on' : ''} onClick={() => (setVote('up'), toast('Thanks for the feedback 💙'))}>
            <ThumbsUp size={17} />
            <Tick />
          </button>
          <button type="button" aria-label="Bad answer" aria-pressed={vote === 'down'} className={vote === 'down' ? 'on' : ''} onClick={() => (setVote('down'), toast('Thanks, I’ll keep improving'))}>
            <ThumbsDown size={17} />
            <Tick />
          </button>
        </div>
      )}
    </motion.div>
  )
}

export default function Ai({ panel = false, onClose, initialQ }) {
  const data = useData()
  const { save } = data
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const reduce = useReducedMotion()
  const name = useUserName().split(' ')[0]
  const first = name === 'Guest' ? '' : name
  const [msgs, setMsgs] = useState(loadChat)
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [animId, setAnimId] = useState(null)
  const [history, setHistory] = useState(false)
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const typingOn = !reduce && (readPref('pl:aiPrefs', {}) || {}).typing !== false

  useEffect(() => saveChat(msgs), [msgs])
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' })
  }, [msgs, thinking, reduce])

  const ask = (text) => {
    const q = text.trim()
    if (!q || thinking) return
    setInput('')
    setMsgs((m) => [...m, { id: uid(), role: 'user', text: q, at: Date.now() }])
    setThinking(true)
    sounds.tap?.()
    const started = Date.now()
    const reply = (a) => {
      const id = uid()
      setThinking(false)
      setAnimId(id)
      setMsgs((m) => [...m, { id, role: 'ai', at: Date.now(), ...a }])
    }
    const local = answer(q, data, { name: first })
    // Commands with buttons (set budgets, create a goal …) are always worked out on the phone, so what
    // the buttons save is exact. Everything else: Hisaab AI online when available, else on the phone.
    const writes = (local.actions || []).filter((x) => x.kind !== 'navigate')
    if (onlineOn() && !writes.length) {
      const history = [...msgs.slice(-10), { role: 'user', text: q }].map((m) => ({ role: m.role, text: [m.text, m.after].filter(Boolean).join('\n\n') }))
      askOnline(history, moneySummary(data))
        .then((text) => reply({ text, chips: local.chips, actions: local.actions, online: true })) // keep handy links (e.g. Open Budget Planner)
        .catch(() => reply(local))
      return
    }
    setTimeout(() => reply(local), Math.max(0, (reduce ? 150 : 700 + Math.random() * 500) - (Date.now() - started)))
  }

  // ?q=… (from budgets / notifications) → ask straight away
  useEffect(() => {
    const q = initialQ || (!panel && params.get('q'))
    if (q) {
      if (!panel) setParams({}, { replace: true })
      ask(q)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const runAction = async (msg, a, i) => {
    try {
      if (a.kind === 'navigate') return navigate(a.to)
      if (a.kind === 'setBudgets') {
        for (const b of a.payload) await save('categories', { id: b.id, budget: b.budget })
        toast.success(a.payload.length > 1 ? `${a.payload.length} budgets saved` : `${a.payload[0].name} budget saved`, { action: { label: 'View', onClick: () => navigate('/budgets') } })
      }
      if (a.kind === 'createGoal') {
        if (!data.features.goals) return toast.error('Savings goals need the one-time database update first.')
        await save('goals', { name: a.payload.name, target: a.payload.target, target_date: monthsFromNow(a.payload.months || 12), icon: 'target', color: '#743EE4' })
        toast.success('Goal created', { action: { label: 'View', onClick: () => navigate('/goals') } })
      }
      sounds.success()
      setMsgs((m) => m.map((x) => (x.id === msg.id ? { ...x, done: [...(x.done || []), i] } : x)))
    } catch (e) {
      toast.error(e.message)
    }
  }

  const lastAi = [...msgs].reverse().find((m) => m.role === 'ai')
  const chips = lastAi?.chips?.length ? lastAi.chips : ['Budget Planner', 'Spending Insights', 'Goal Tracker']
  const questions = useMemo(() => msgs.filter((m) => m.role === 'user').reverse(), [msgs])
  const empty = msgs.length === 0

  return (
    <div className={`ai-screen ${panel ? 'ai-panel' : ''}`}>
      <div className="ai-sky" aria-hidden="true">
        <span className="sky-dots" />
      </div>
      <header className="ai-top">
        <RoundBtn icon={X} label="Close" onClick={() => (panel ? onClose() : navigate(-1))} className="glass" />
        <span className="grow" />
        <RoundBtn icon={ScanLine} label="Scan receipt" onClick={() => navigate('/scan')} className="glass" />
        <RoundBtn icon={History} label="Chat history" onClick={() => setHistory(true)} className="glass" />
      </header>

      <main className="ai-body">
        {empty ? (
          <div className="ai-welcome">
            <motion.div layoutId="ai-orb" transition={{ type: 'spring', stiffness: 220, damping: 26 }}>
              <Orb size={150} state={thinking ? 'thinking' : 'idle'} />
            </motion.div>
            <Welcome name={first} animate={typingOn} />
          </div>
        ) : (
          <>
            <div className="chat-divider">
              <span>Today · Your personal finance conversation</span>
            </div>
            {msgs.map((m) =>
              m.role === 'user' ? (
                <motion.div key={m.id} className="msg user" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="bubble user-bubble">{m.text}</div>
                  <div className="msg-tools right">
                    <button
                      type="button"
                      aria-label="Edit question"
                      onClick={() => {
                        setInput(m.text)
                        inputRef.current?.focus()
                      }}
                    >
                      <Pencil size={16} />
                      <Tick />
                    </button>
                    <button type="button" aria-label="Copy question" onClick={() => navigator.clipboard?.writeText(m.text).then(() => toast.success('Copied'))}>
                      <Copy size={16} />
                      <Tick />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <Reply key={m.id} msg={m} animate={typingOn && m.id === animId} onTyped={() => setAnimId(null)} onAction={runAction} />
              ),
            )}
            <AnimatePresence>
              {thinking && (
                <motion.div className="msg ai" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <div className="msg-who">
                    <Orb size={26} state="thinking" /> Hisaab AI
                  </div>
                  <div className="thinking">Thinking…</div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
        <div ref={endRef} />
      </main>

      <footer className="ai-foot">
        <div className="chips">
          {chips.map((c) => (
            <button key={c} type="button" className="chip soft" onClick={() => ask(c)} disabled={thinking}>
              {c}
              <Tick />
            </button>
          ))}
        </div>
        <form
          className="ai-input"
          onSubmit={(e) => {
            e.preventDefault()
            ask(input)
          }}
        >
          <button type="button" className="ai-plus" aria-label="Scan a receipt" onClick={() => navigate('/scan')}>
            <Plus size={20} />
            <Tick />
          </button>
          <input ref={inputRef} placeholder="Write here.." value={input} maxLength={300} onChange={(e) => setInput(e.target.value)} aria-label="Ask Hisaab AI" enterKeyHint="send" />
          <button type="submit" className="ai-send" aria-label="Send" disabled={!input.trim() || thinking}>
            <ArrowUp size={21} />
            <Tick />
          </button>
        </form>
      </footer>

      <Sheet open={history} onClose={() => setHistory(false)} title="Chat history">
        <div className="entry-form">
          {questions.length ? (
            <ul className="history-list">
              {questions.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setHistory(false)
                      ask(q.text)
                    }}
                  >
                    <span className="grow">{q.text}</span>
                    <small className="muted">{new Date(q.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small>
                    <Tick />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">No questions yet.</p>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              clearChat()
              setMsgs([])
              setHistory(false)
            }}
          >
            <Plus size={17} /> New conversation
            <Tick />
          </button>
          <p className="hint">Private: chats stay on this phone{first ? '' : ' (and are not kept in guest mode)'}.</p>
        </div>
      </Sheet>
    </div>
  )
}

function Welcome({ name, animate }) {
  const full = `Hi${name ? ` ${name}` : ''}, let's make your money `
  const tail = 'work better'
  const all = full + tail
  const [n, setN] = useState(animate ? 0 : all.length)
  useEffect(() => {
    if (!animate) return
    const t = setInterval(() => setN((x) => (x >= all.length ? (clearInterval(t), x) : x + 1)), 38)
    return () => clearInterval(t)
  }, [animate, all.length])
  return (
    <h1 className="ai-hello" aria-label={all}>
      <span aria-hidden="true">
        {all.slice(0, Math.min(n, full.length))}
        <em>{n > full.length ? tail.slice(0, n - full.length) : ''}</em>
      </span>
    </h1>
  )
}

