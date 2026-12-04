import { motion, useReducedMotion } from 'framer-motion'
import { useEffect } from 'react'
import { LogoMark } from '../components/Logo'
import Orb from '../ui/Orb'

/** Launch screen: a soft purple glow, the logo tile, "Hisaab Wise", the tagline and the Hisaab AI orb. */
export default function Splash() {
  const reduce = useReducedMotion()
  // the page behind matches the splash (no different-coloured strip by the home indicator)
  useEffect(() => {
    document.documentElement.classList.add('splashing')
    return () => document.documentElement.classList.remove('splashing')
  }, [])
  const enter = (delay, from = {}) => (reduce ? {} : { initial: { opacity: 0, ...from }, animate: { opacity: 1, scale: 1, y: 0 }, transition: { delay, type: 'spring', stiffness: 170, damping: 22 } })
  return (
    <div className="splash-screen" role="status" aria-label="Loading Hisaab Wise">
      <span className="splash-glow" aria-hidden="true" />
      <div className="splash-center">
        <motion.div className="splash-mark" {...enter(0, { scale: 0.86 })}>
          <LogoMark size={120} />
        </motion.div>
        <motion.div className="splash-brand" {...enter(0.18, { y: 10 })}>
          <p className="splash-word">
            Hisaab <span>Wise</span>
          </p>
          <p className="splash-tag">Your AI-powered money companion</p>
        </motion.div>
      </div>
      <motion.div className="splash-orb" {...enter(0.36, { y: 8 })}>
        <Orb size={60} />
      </motion.div>
    </div>
  )
}
