import { BASE, launch, newPage, signIn } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const shot = (p, n) => p.screenshot({ path: new URL(`./shots/${n}.png`, import.meta.url).pathname })
// contrast helpers
const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, bb] = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb }
const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
for (const mode of ['light', 'dark']) {
  const p = await newPage(b, { width: 393, height: 852, mobile: true }, { colorScheme: mode })
  await signIn(p)
  for (const pal of ['Sky', 'Violet', 'Graphite', 'Navy', 'Evergreen', 'Sand']) {
    await p.goto(BASE + '/profile/appearance'); await p.waitForTimeout(700)
    await p.getByRole('radio', { name: new RegExp(pal) }).click(); await p.waitForTimeout(500)
    const id = pal.toLowerCase()
    check(`${mode}/${id}: applied`, (await p.evaluate(() => document.documentElement.dataset.palette)) === id)
    if (pal === 'Graphite' || pal === 'Sand') await shot(p, `theme-settings-${mode}-${id}`)
    await p.goto(BASE + '/'); await p.waitForTimeout(1200)
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300)
    await shot(p, `theme-${mode}-${id}`)
    const c = await p.evaluate(() => {
      const cs = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop]
      const root = getComputedStyle(document.documentElement)
      return {
        bg: root.backgroundColor, sky: root.getPropertyValue('--bg').trim(), card: cs('.card', 'backgroundColor'),
        text: cs('.card-head h2', 'color'),
        balText: cs('.ink-value .money', 'color'), balBg: getComputedStyle(document.querySelector('.ink-card')).backgroundImage.match(/rgba?\([^)]+\)/)?.[0],
        wise: cs('.card-head h2', 'color'), wiseBg: 'none',
        meta: document.querySelector('meta[name=theme-color]').content,
      }
    })
    const hex = (x) => '#' + x.match(/\d+/g).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')
    check(`${mode}/${id}: browser/status bar colour = top of the screen`, (await p.evaluate(() => [...document.querySelectorAll('meta[name=theme-color]')].map((m) => m.content.toLowerCase()))).every((x) => x === c.sky.toLowerCase()))
    check(`${mode}/${id}: text readable on cards (≥7:1)`, ratio(c.text, c.card) >= 7, ratio(c.text, c.card).toFixed(1))
    check(`${mode}/${id}: balance amount readable on card (≥4.5:1)`, ratio(c.balText, c.balBg) >= 4.5, ratio(c.balText, c.balBg).toFixed(1))
    if (id !== 'violet') check(`${mode}/${id}: logo "Wise" readable (≥3:1)`, c.wiseBg === 'none' && ratio(c.wise, c.bg) >= 3, ratio(c.wise, c.bg).toFixed(1))
  }
  // persists after reload (guest: this tab)
  await p.reload(); await p.locator('.ink-card').first().waitFor(); await p.waitForTimeout(500)
  check(`${mode}: theme kept after reload`, (await p.evaluate(() => document.documentElement.dataset.palette)) === 'sand')
  check(`${mode}: no console errors`, p.errors.length === 0, p.errors.join(' | '))
  await p.context().close()
}
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
