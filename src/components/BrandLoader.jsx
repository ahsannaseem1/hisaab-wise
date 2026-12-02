import { motion } from 'framer-motion'
import { LogoMark } from './Logo'

/** Wallet logo with a spinning gradient ring. Used for app start and full refreshes. */
export default function BrandLoader({ size = 56, label }) {
  return (
    <div className="brand-loader" role="status" aria-live="polite">
      <span className="brand-loader-ring" style={{ width: size + 18, height: size + 18 }} aria-hidden="true" />
      <motion.span animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }} style={{ display: 'grid' }}>
        <LogoMark size={size} />
      </motion.span>
      <span className={label ? 'brand-loader-label' : 'sr-only'}>{label || 'Loading'}</span>
    </div>
  )
}

/** Small pill shown at the top while data refreshes (content below shows skeletons). */
export function RefreshPill() {
  return (
    <motion.div className="refresh-pill" role="status" aria-live="polite" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
      <span className="refresh-pill-mark">
        <span className="brand-loader-ring" aria-hidden="true" />
        <LogoMark size={20} />
      </span>
      Refreshing…
    </motion.div>
  )
}
