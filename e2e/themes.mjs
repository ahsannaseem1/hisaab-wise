// One brand, two modes: white & purple (default) and black & purple (dark mode). No other themes.
// Checks colours, readability, the logo, the dark-mode switch, and that old saved themes are ignored.
import { BASE, launch, newPage, signIn } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r, g, bb] = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb }
const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const hex = (x) => '#' + x.match(/\d+/g).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')
const go = (p, u) => p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u)

async function colours(p) {
  return p.evaluate(() => {
    const cs = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop]
    const root = getComputedStyle(document.documentElement)
    return {
      theme: document.documentElement.dataset.theme, palette: document.documentElement.dataset.palette || null,
      bg: root.getPropertyValue('--bg').trim(), primary: root.getPropertyValue('--primary').trim(),
      card: cs('.card', 'backgroundColor'), text: cs('.card-head h2', 'color'),
      balText: cs('.ink-value .money', 'color'), hero: getComputedStyle(document.querySelector('.ink-card')).backgroundImage,
      wise: cs('.logo-wise', 'color'), hisaab: cs('.logo-name', 'color'), page: getComputedStyle(document.body).backgroundColor,
      tile: getComputedStyle(document.querySelector('.logo-mark rect')).fill, meta: [...document.querySelectorAll('meta[name=theme-color]')].map((m) => m.content.toLowerCase()),
      blur: [...document.querySelectorAll('.card, .dock, .ink-card, .round-btn')].some((e) => { const v = getComputedStyle(e).backdropFilter; return v && v !== 'none' }),
    }
  })
}

// ── default: white & purple, even if the phone is in dark mode or an old theme was saved ──
for (const scheme of ['light', 'dark']) {
  const p = await newPage(b, { width: 393, height: 852, mobile: true }, { colorScheme: scheme })
  await p.addInitScript(() => { try { if (!sessionStorage.getItem('t-set')) { localStorage.setItem('pl:palette', '"navy"'); sessionStorage.setItem('t-set', '1') } } catch {} })
  await signIn(p)
  const c = await colours(p)
  check(`default (phone in ${scheme} mode): white & purple`, c.theme === 'light' && c.bg === '#f7f6fb' && c.primary === '#743ee4', JSON.stringify({ t: c.theme, bg: c.bg, p: c.primary }))
  check(`default (phone in ${scheme} mode): an old saved theme (Navy) is ignored`, !c.palette)
  await p.context().close()
}

for (const mode of ['light', 'dark']) {
  const p = await newPage(b, { width: 393, height: 852, mobile: true })
  await signIn(p)
  await go(p, '/profile/appearance'); await p.waitForTimeout(800)
  check(`${mode}: Appearance has only the dark-mode switch (no theme picker)`, (await p.getByRole('radio').count()) === 0 && (await p.getByRole('switch', { name: 'Dark mode' }).count()) === 1)
  if (mode === 'dark') await p.getByRole('switch', { name: 'Dark mode' }).click()
  await p.waitForTimeout(400)
  await go(p, '/'); await p.waitForTimeout(1300)
  const c = await colours(p)
  check(`${mode}: mode applied`, c.theme === mode)
  check(`${mode}: page colour`, c.bg === (mode === 'dark' ? '#141218' : '#f7f6fb'), c.bg)
  check(`${mode}: brand purple`, c.primary === (mode === 'dark' ? '#9466f0' : '#743ee4'), c.primary)
  check(`${mode}: balance card is the purple gradient`, /linear-gradient/.test(c.hero) && /(132, 85, 236|116, 66, 230)/.test(c.hero), c.hero.slice(0, 80))
  check(`${mode}: flat – no frosted glass on cards, tab bar, buttons`, !c.blur)
  check(`${mode}: status bar colour = page colour`, c.meta.every((x) => x === c.bg.toLowerCase()), c.meta.join(','))
  check(`${mode}: logo tile is the brand purple`, hex(c.tile) === '#743ee4', c.tile)
  const bgRgb = `rgb(${c.bg.slice(1).match(/../g).map((h) => parseInt(h, 16)).join(', ')})`
  check(`${mode}: logo "Hisaab" = text colour, "Wise" = purple, readable (≥3:1)`, c.hisaab === c.text && ratio(c.wise, bgRgb) >= 3, `${c.hisaab} / ${c.wise} (${ratio(c.wise, bgRgb).toFixed(1)}:1)`)
  check(`${mode}: text readable on cards (≥7:1)`, ratio(c.text, c.card) >= 7, ratio(c.text, c.card).toFixed(1))
  const heroColour = c.hero.match(/rgba?\([^)]+\)/)?.[0]
  check(`${mode}: balance readable on the purple card (≥4.5:1)`, ratio(c.balText, heroColour) >= 4.5, ratio(c.balText, heroColour).toFixed(1))
  await p.reload(); await p.locator('.ink-card').first().waitFor(); await p.waitForTimeout(500)
  check(`${mode}: kept after reload`, (await p.evaluate(() => document.documentElement.dataset.theme)) === mode)
  check(`${mode}: no console errors`, p.errors.length === 0, p.errors.join(' | '))
  await p.context().close()
}
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
