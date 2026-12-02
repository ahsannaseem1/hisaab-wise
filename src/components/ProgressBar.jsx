import { motion } from 'framer-motion'

export default function ProgressBar({ value, color, level }) {
  const pct = Math.min(1, Math.max(0, value)) * 100
  const fill = level === 'over' ? 'var(--critical)' : level === 'near' ? 'var(--warning)' : color
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <motion.div
        className="progress-fill"
        style={{ background: fill }}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  )
}
