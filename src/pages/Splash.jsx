import { motion } from 'framer-motion'
import { Lock } from 'lucide-react'
import Logo from '../components/Logo'
import Orb from '../ui/Orb'

/** Launch screen: the Hisaab AI orb, the logo and the tagline. Auto-advances. */
export default function Splash() {
  return (
    <div className="splash-screen" role="status" aria-label="Loading Hisaab Wise">
      <span className="sky-dots" aria-hidden="true" />
      <motion.div className="splash-orb" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }}>
        <Orb size={170} ring />
      </motion.div>
      <motion.div className="splash-brand" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, type: 'spring', stiffness: 200, damping: 22 }}>
        <Logo size={44} />
        <p>
          Your AI-powered <em>money companion</em>
        </p>
      </motion.div>
      <motion.p className="splash-foot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
        <Lock size={13} /> Bank-level encryption
      </motion.p>
    </div>
  )
}
