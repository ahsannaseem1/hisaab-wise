import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Tick from './Tick'

const MOBILE = '(max-width: 720px)'

const useIsMobile = () => {
  const [m, setM] = useState(() => window.matchMedia(MOBILE).matches)
  useEffect(() => {
    const mq = window.matchMedia(MOBILE)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return m
}

/**
 * The part of the screen not covered by the on-screen keyboard.
 * iOS doesn't shrink the page when the keyboard opens – it overlays it – so the
 * full-screen form sizes itself to this instead, keeping fields and the Save button visible.
 */
const useVisibleViewport = (enabled) => {
  const [vv, setVv] = useState(null)
  useEffect(() => {
    const v = window.visualViewport
    if (!enabled || !v) return
    const on = () => setVv({ height: v.height, top: v.offsetTop, keyboard: window.innerHeight - v.height > 120 })
    on()
    v.addEventListener('resize', on)
    v.addEventListener('scroll', on)
    return () => {
      v.removeEventListener('resize', on)
      v.removeEventListener('scroll', on)
    }
  }, [enabled])
  return vv
}

/** Full-screen page on phones (keyboard-safe), centred dialog on larger screens. */
export default function Sheet({ open, onClose, title, children, wide = false }) {
  const mobile = useIsMobile()
  const vv = useVisibleViewport(open && mobile)
  const bodyRef = useRef(null)
  const drag = useDragControls()

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  // When a field gets focus, bring it to the middle of the visible area once the keyboard is up.
  useEffect(() => {
    if (!open) return
    const body = bodyRef.current
    if (!body) return
    const onFocus = (e) => {
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
      setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320)
    }
    body.addEventListener('focusin', onFocus)
    return () => body.removeEventListener('focusin', onFocus)
  }, [open, mobile])

  const variants = mobile
    ? { hidden: { y: '100%' }, show: { y: 0 } }
    : { hidden: { opacity: 0, scale: 0.94, y: 24 }, show: { opacity: 1, scale: 1, y: 0 } }

  const fullScreenStyle = mobile && vv ? { top: vv.top, height: vv.height } : undefined

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`sheet-root ${mobile ? 'is-fullscreen' : ''}`}>
          {!mobile && <motion.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`sheet ${wide ? 'sheet-wide' : ''} ${mobile ? 'sheet-full' : ''} ${vv?.keyboard ? 'kb-open' : ''}`}
            style={fullScreenStyle}
            variants={variants}
            initial="hidden"
            animate="show"
            exit="hidden"
            transition={{ type: 'spring', damping: 34, stiffness: 360 }}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, info) => (info.offset.y > 110 || info.velocity.y > 650) && onClose()}
          >
            <span className="sheet-grabber" aria-hidden="true" onPointerDown={(e) => drag.start(e)} />
            <header className="sheet-head" onPointerDown={(e) => !e.target.closest('button') && drag.start(e)} style={{ touchAction: 'none' }}>
              <h2>{title}</h2>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <X size={20} />
                <Tick />
              </button>
            </header>
            <div className="sheet-body" ref={bodyRef}>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
