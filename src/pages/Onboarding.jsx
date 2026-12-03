import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, ArrowUp, PiggyBank, Utensils } from 'lucide-react'
import { useState } from 'react'
import Tick from '../components/Tick'
import useSwipe from '../components/useSwipe'
import { writePref } from '../lib/storage'
import Orb from '../ui/Orb'
import { PrimaryBtn } from '../ui/kit'

export const ONBOARDED_KEY = 'pl:onboarded' // device setting: shown on first launch only

const SLIDES = [
  {
    title: (
      <>
        Meet Hisaab AI, your money <em>companion</em>
      </>
    ),
    text: 'Track spending, plan budgets and reach your savings goals. Just ask Hisaab AI anything about your money.',
    chips: ['Smart budgets', 'Spending insights', 'Savings goals'],
  },
  {
    title: (
      <>
        Every rupee, <em>in one place</em>
      </>
    ),
    text: 'Income, expenses, loans and how you paid: cash, card, bank or JazzCash. Works offline and syncs when you are back online.',
    chips: ['Payment methods', 'Works offline', 'Excel import'],
  },
  {
    title: (
      <>
        Scan it, <em>save it</em>
      </>
    ),
    text: 'Point your camera at a receipt and Hisaab AI fills in the amount, shop and category for you. Private: it reads it on your phone.',
    chips: ['Receipt scanning', 'Face ID', 'Private'],
  },
]

export default function Onboarding({ onDone }) {
  const [i, setI] = useState(0)
  const [dir, setDir] = useState(1)
  const go = (n) => {
    if (n < 0 || n >= SLIDES.length) return
    setDir(n > i ? 1 : -1)
    setI(n)
  }
  const finish = () => {
    writePref(ONBOARDED_KEY, true)
    onDone()
  }
  const swipe = useSwipe({ onLeft: () => go(i + 1), onRight: () => go(i - 1) })
  const s = SLIDES[i]
  return (
    <div className="onboarding" {...swipe}>
      <div className="onb-top">
        <span className="sky-dots" aria-hidden="true" />
        <button type="button" className="skip-btn" onClick={finish}>
          Skip
          <Tick />
        </button>
        <motion.div className="onb-orb" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 140, damping: 16 }}>
          <Orb size={200} />
        </motion.div>
        <motion.div className="float-card fc-1" initial={{ opacity: 0, x: -30, rotate: -6 }} animate={{ opacity: 1, x: 0, rotate: -4 }} transition={{ delay: 0.3, type: 'spring', stiffness: 160, damping: 16 }}>
          <span className="fc-icon pos">
            <ArrowUp size={16} />
          </span>
          <span>
            <small>Saved this month</small>
            <strong className="pos">+Rs 6,400</strong>
          </span>
        </motion.div>
        <motion.div className="float-card fc-2" initial={{ opacity: 0, x: 30, rotate: 6 }} animate={{ opacity: 1, x: 0, rotate: 3 }} transition={{ delay: 0.45, type: 'spring', stiffness: 160, damping: 16 }}>
          <span className="fc-icon neg">
            <Utensils size={16} />
          </span>
          <span>
            <small>Food spending</small>
            <strong>−12%</strong>
          </span>
        </motion.div>
        <motion.div className="float-bubble" initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.6 }}>
          Where did my money go? 🤔
        </motion.div>
        <motion.div className="float-card fc-3" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75 }}>
          <span className="fc-icon pri">
            <PiggyBank size={16} />
          </span>
          <span>
            <small>Emergency fund</small>
            <strong>64%</strong>
          </span>
        </motion.div>
      </div>
      <div className="onb-body">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div key={i} className="onb-slide" custom={dir} initial={{ opacity: 0, x: dir * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -40 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
            <h1>{s.title}</h1>
            <p>{s.text}</p>
            <div className="chips center">
              {s.chips.map((c) => (
                <span key={c} className="chip soft">
                  {c}
                </span>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
        <div className="dots" role="tablist" aria-label="Slides">
          {SLIDES.map((_, n) => (
            <button key={n} type="button" role="tab" aria-selected={n === i} aria-label={`Slide ${n + 1}`} className={n === i ? 'on' : ''} onClick={() => go(n)}>
              <Tick />
            </button>
          ))}
        </div>
        <PrimaryBtn type="button" onClick={() => (i < SLIDES.length - 1 ? go(i + 1) : finish())}>
          {i < SLIDES.length - 1 ? 'Next' : 'Sign in'} <ArrowRight size={18} />
        </PrimaryBtn>
        <button type="button" className="link-btn center" onClick={finish}>
          I already have an account
          <Tick />
        </button>
      </div>
    </div>
  )
}
