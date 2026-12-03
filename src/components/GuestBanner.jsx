import { motion } from 'framer-motion'
import { Eye, LogIn } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Tick from './Tick'

/** Shown on every page in guest mode: sample data, nothing is saved. */
export default function GuestBanner() {
  const { isGuest, signOut } = useAuth()
  if (!isGuest) return null
  return (
    <motion.div className="guest-banner" role="status" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
      <Eye size={16} />
      <span>
        <strong>Guest mode</strong> · sample data, nothing is saved
      </span>
      <button className="btn btn-ghost small" onClick={signOut}>
        <LogIn size={15} /> Exit
        <Tick />
      </button>
    </motion.div>
  )
}
