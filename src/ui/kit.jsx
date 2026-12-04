import { motion } from 'framer-motion'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { createElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { iconFor } from '../lib/icons'
import GuestBanner from '../components/GuestBanner'
import ReinstallTip from '../components/ReinstallTip'
import SyncBanner from '../components/SyncBanner'
import Tick from '../components/Tick'

/** Page wrapper. variant: 'sky' (deep blue header) | 'soft' (light sky) | 'plain' | 'dark' */
export function Screen({ variant = 'soft', className = '', children, banners = true }) {
  return (
    <div className={`screen screen-${variant} ${className}`}>
      <div className="sky" aria-hidden="true">
        <span className="sky-dots" />
      </div>
      <div className="screen-in">
        {banners && (
          <div className="banners">
            <GuestBanner />
            <SyncBanner />
            <ReinstallTip />
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

/** Round glass button used in headers. */
export function RoundBtn({ icon, label, onClick, badge, className = '', ...rest }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.9 }} className={`round-btn ${className}`} onClick={onClick} aria-label={label} title={label} {...rest}>
      {createElement(icon, { size: 20, strokeWidth: 1.9 })}
      {badge ? <span className="round-badge">{badge > 9 ? '9+' : badge}</span> : null}
      <Tick />
    </motion.button>
  )
}

export function BackBtn({ to, label = 'Back' }) {
  const navigate = useNavigate()
  return <RoundBtn icon={ArrowLeft} label={label} onClick={() => (to ? navigate(to) : window.history.length > 1 ? navigate(-1) : navigate('/'))} />
}

/** Header row: [left] title [right] */
export function TopBar({ title, left, right, large = false }) {
  return (
    <header className={`topbar ${large ? 'topbar-large' : ''} ${title ? '' : 'no-title'}`}>
      <div className="topbar-side">{left}</div>
      {title && <h1 className="topbar-title">{title}</h1>}
      <div className="topbar-side right">{right}</div>
    </header>
  )
}

/** Small rounded tile with a thin line icon (category / menu rows). */
export function IconTile({ icon, Icon, size = 44, tone, className = '' }) {
  return (
    <span className={`icon-tile ${tone ? `tone-${tone}` : ''} ${className}`} style={{ width: size, height: size }}>
      {createElement(Icon || iconFor(icon), { size: Math.round(size * 0.42), strokeWidth: 1.8 })}
    </span>
  )
}

/** Horizontally scrollable chips. */
export function Chips({ items, value, onChange, className = '', label, id }) {
  const lens = id || label || 'chips'
  return (
    <div className={`chips ${className}`} role="tablist" aria-label={label}>
      {items.map((it) => {
        const key = typeof it === 'string' ? it : it.value
        const text = typeof it === 'string' ? it : it.label
        const on = value === key
        return (
          <button key={key} type="button" role="tab" aria-selected={on} className={`chip ${on ? 'on' : ''}`} onClick={() => onChange(key)}>
            {on && <motion.span layoutId={`lens-${lens}`} className="chip-lens" transition={{ type: 'spring', stiffness: 480, damping: 34 }} />}
            <span className="chip-label">
              {it.icon ? createElement(it.icon, { size: 15 }) : null}
              {text}
            </span>
            <Tick />
          </button>
        )
      })}
    </div>
  )
}

/** Expense / Income segmented control with a sliding pill. */
export function Segmented({ options, value, onChange, id = 'seg' }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {value === o.value && <motion.span layoutId={`${id}-pill`} className="segmented-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span>{o.label}</span>
          <Tick />
        </button>
      ))}
    </div>
  )
}

/** Thin progress bar. tone: primary | pos | neg | purple | custom colour; hatched = striped fill */
export function Bar({ value, tone = 'primary', color, hatched = false, className = '' }) {
  const pct = Math.max(0, Math.min(1, value || 0))
  return (
    <div className={`bar ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}>
      <motion.span className={`bar-fill tone-${tone} ${hatched ? 'hatched' : ''}`} style={color ? { background: color } : undefined} initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
    </div>
  )
}

/** Light-grey rounded group of rows. */
export function Group({ title, action, children, className = '' }) {
  return (
    <section className={`group ${className}`}>
      {(title || action) && (
        <div className="group-head">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Empty({ icon, title, text, action }) {
  return (
    <div className="empty">
      {icon && <IconTile Icon={icon} size={52} />}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

/** Primary full-width button */
export function PrimaryBtn({ children, className = '', ...rest }) {
  return (
    <motion.button whileTap={{ scale: 0.97 }} className={`btn-primary-lg ${className}`} {...rest}>
      {children}
      <Tick />
    </motion.button>
  )
}

/** Stagger-in helper for lists/cards */
export const rise = (i = 0) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: Math.min(i, 10) * 0.04, type: 'spring', stiffness: 260, damping: 26 } })

/** ‹ December 2026 › – month switcher (no future months). */
export function MonthPill({ month, label, onPrev, onNext, nextDisabled }) {
  return (
    <span className="month-pill">
      <button type="button" aria-label="Previous month" onClick={onPrev}>
        <ChevronLeft size={17} />
        <Tick />
      </button>
      <span>{label}</span>
      <button type="button" aria-label="Next month" disabled={nextDisabled} onClick={onNext}>
        <ChevronRight size={17} />
        <Tick />
      </button>
    </span>
  )
}
