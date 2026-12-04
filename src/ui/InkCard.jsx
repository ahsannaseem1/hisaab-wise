import { motion } from 'framer-motion'
import { ArrowUpRight, TrendingDown, TrendingUp } from 'lucide-react'
import { createElement } from 'react'
import Tick from '../components/Tick'
import Money from './Money'
import RollingMoney from './RollingMoney'

/** The dark "hero" card: icon + label, big amount, a pill, and two tiles underneath. */
export function InkCard({ icon, label, value, right, pill, pillTone = 'pos', tiles, children, className = '', roll = false, rollFrom, ...rest }) {
  return (
    <motion.section className={`ink-card ${className}`} initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 26 }} {...rest}>
      <div className="ink-main">
        <span className="ink-sheen" aria-hidden="true" />
        <div className="ink-head">
          {icon && <span className="ink-icon">{createElement(icon, { size: 18, strokeWidth: 1.8 })}</span>}
          <span className="ink-label">{label}</span>
          {right}
        </div>
        {value !== undefined && (
          <div className="ink-value">
            {roll ? <RollingMoney value={value} from={rollFrom} className="money-xl" /> : <Money value={value} count className="money-xl" />}
            {children}
          </div>
        )}
        {pill && (
          <span className={`ink-pill tone-${pillTone}`}>
            {pillTone === 'neg' ? <TrendingDown size={15} /> : <TrendingUp size={15} />} {pill}
          </span>
        )}
      </div>
      {tiles && (
        <div className="ink-tiles">
          {tiles.map((t) => (
            <InkTile key={t.label} {...t} />
          ))}
        </div>
      )}
    </motion.section>
  )
}

export function InkTile({ icon, label, value, tone = 'income', onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag type={onClick ? 'button' : undefined} className="ink-tile" onClick={onClick}>
      <span className={`ink-tile-icon tone-${tone}`}>{createElement(icon, { size: 17, strokeWidth: 2 })}</span>
      <span className="ink-tile-text">
        <small>{label}</small>
        <Money value={value} className="money-sm" />
      </span>
      {onClick && <ArrowUpRight size={15} className="ink-tile-arrow" />}
      {onClick && <Tick />}
    </Tag>
  )
}
