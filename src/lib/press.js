// Interactive glass: while pressed, a soft highlight follows the finger (CSS .press-light / .pressing).
const SEL = '.round-btn, .chip, .quick-btn, .cat-tile, .pay-chip, .menu-row, .tx-row, .cat-row, .budget-row, .notif, .btn-primary-lg, .cur-row, .stat-tile, .mt-row-btn, .faceid-square'
let el = null
const place = (e) => {
  if (!el) return
  const r = el.getBoundingClientRect()
  el.style.setProperty('--px', `${e.clientX - r.left}px`)
  el.style.setProperty('--py', `${e.clientY - r.top}px`)
}
const release = () => {
  el?.classList.remove('pressing')
  el = null
}
export function installPressLight() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const t = e.target instanceof Element ? e.target.closest(SEL) : null
      if (!t) return
      el = t
      t.classList.add('press-light', 'pressing')
      place(e)
    },
    { passive: true, capture: true },
  )
  document.addEventListener('pointermove', place, { passive: true })
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, release, { passive: true })
}
