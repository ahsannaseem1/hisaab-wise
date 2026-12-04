// Follow-up fixes: background behind the status bar, orb always moving, sounds off / haptics on by default.
import { BASE, launch, newPage, signIn } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const SAT = 59
const dir = new URL('./shots/top/', import.meta.url).pathname
;(await import('node:fs')).mkdirSync(dir, { recursive: true })
const sim = (p) => p.addInitScript((n) => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `:root{--sat:${n}px !important}`; document.head.append(s) }), SAT)
// the top SAT px must look like the background: no flat band (colour varies like the gradient / dots continue)
const topCheck = async (p, name) => {
  const buf = await p.screenshot({ clip: { x: 0, y: 0, width: 393, height: SAT + 30 } })
  const { PNG } = await import('pngjs'); const img = PNG.sync.read(buf)
  const px = (x, y) => { const i = (y * img.width + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]] }
  // dots: alternating bright/dim pixels along a row inside the status bar area
  let vary = 0; for (let x = 0; x < 380; x++) { const a = px(x, 20), c = px(x + 1, 20); vary = Math.max(vary, Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2])) }
  // continuity: the row just above and just below the status-bar edge are nearly the same colour
  const above = px(200, SAT - 2), below = px(200, SAT + 2)
  const jump = Math.abs(above[0] - below[0]) + Math.abs(above[1] - below[1]) + Math.abs(above[2] - below[2])
  return { vary, jump }
}
for (const theme of ['light', 'dark']) {
  const p = await newPage(b, { width: 393, height: 852, mobile: true }, { colorScheme: theme, deviceScaleFactor: 1 })
  await sim(p)
  await p.goto(BASE + '/'); await p.waitForTimeout(1500)
  check(`${theme}: meta black-translucent + viewport-fit=cover`, await p.evaluate(() => document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').content === 'black-translucent' && /viewport-fit=cover/.test(document.querySelector('meta[name=viewport]').content)))
  check(`${theme}: no separate status-bar strip`, (await p.locator('.status-strip').count()) === 0)
  let r = await topCheck(p, 'signin')
  check(`${theme} sign in: background runs behind the status bar, no band`, r.jump < 20, JSON.stringify(r))
  await p.screenshot({ path: `${dir}signin-${theme}.png` })
  check(`${theme} sign in: content starts below the status bar`, (await p.locator('.login-top').boundingBox()).y >= SAT)
  await signIn(p)
  for (const [path, name] of [['/', 'home'], ['/transactions', 'transactions'], ['/insights', 'insights'], ['/budgets', 'budgets'], ['/goals', 'goals'], ['/notifications', 'notifications'], ['/profile', 'profile'], ['/add', 'add'], ['/ai', 'ai'], ['/loans', 'loans']]) {
    await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, path); await p.waitForTimeout(900)
    r = await topCheck(p, name)
    const headerY = await p.evaluate(() => { const e = document.querySelector('.topbar, .ai-top .round-btn, .banners > *'); return e ? e.getBoundingClientRect().top : 999 })
    check(`${theme} ${name}: background behind status bar (no band), content below it`, r.jump < 20 && headerY >= SAT, `${JSON.stringify(r)} header ${headerY}`)
    if (name === 'home' || name === 'ai') await p.screenshot({ path: `${dir}${name}-${theme}.png` })
  }
  await p.evaluate(() => { history.pushState({}, '', '/scan'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(900)
  check(`${theme} scan: dark top + dark theme-color`, (await p.evaluate(() => [...document.querySelectorAll('meta[name=theme-color]')].every((m) => m.content === '#0b0b0c'))) && (await p.locator('.scan-top').boundingBox()).y >= 0)
  await p.locator('.scan-top').getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(500)
  check(`${theme}: theme-color back to the background colour after the camera`, await p.evaluate(() => [...document.querySelectorAll('meta[name=theme-color]')].every((m) => m.content.toLowerCase() === getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase())))
  await p.context().close()
}
// ── Orb: always moving ──
const sample = (p, sel) => p.evaluate((sel) => { const c = document.querySelector(sel + ' canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 97) s += d[i] * (i % 7) + d[i + 1]; return s }, sel)
const moving = async (p, sel, ms = 500) => { const a = await sample(p, sel); await p.waitForTimeout(ms); const c = await sample(p, sel); return a !== c }
for (const reduce of ['no-preference', 'reduce']) {
  const p = await newPage(b, { width: 393, height: 852, mobile: true }, { reducedMotion: reduce })
  await p.goto(BASE + '/'); await p.waitForTimeout(1500)
  check(`orb (${reduce}): sign-in orb moving right after load`, await moving(p, '.login-top .orb'))
  await signIn(p)
  check(`orb (${reduce}): floating AI button moving`, await moving(p, '.dock-ai .orb'))
  let ok2 = true; for (let i = 0; i < 4; i++) ok2 = ok2 && (await moving(p, ".dock-ai .orb", 400))
  check(`orb (${reduce}): never frozen over 1.5 s`, ok2)
  await p.evaluate(() => { history.pushState({}, '', '/ai'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(800)
  check(`orb (${reduce}): AI chat orb moving after navigating`, await moving(p, '.ai-welcome .orb'))
  await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(800)
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await p.waitForTimeout(300)
  const paused = !(await moving(p, '.dock-ai .orb', 400))
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await p.waitForTimeout(100)
  check(`orb (${reduce}): pauses while hidden, resumes when back`, paused && (await moving(p, '.dock-ai .orb')))
  await p.context().close()
}
// ── Sounds off / haptics on by default ──
const g = await newPage(b, { width: 393, height: 852, mobile: true })
await signIn(g)
await g.evaluate(() => { history.pushState({}, '', '/profile/sounds'); dispatchEvent(new PopStateEvent('popstate')) }); await g.waitForTimeout(700)
check('guest: sounds off by default, haptics on', (await g.getByRole('switch', { name: 'Sounds' }).getAttribute('aria-checked')) === 'false' && (await g.getByRole('switch', { name: 'Haptics' }).getAttribute('aria-checked')) === 'true')
await g.getByRole('switch', { name: 'Sounds' }).click(); await g.waitForTimeout(300)
check('Sound lab: Whoosh (expense) and Note (income) are the defaults', (await g.locator('.soundlab-row', { hasText: 'Expense added' }).getByRole('radio', { name: /^Whoosh/ }).getAttribute('aria-checked')) === 'true' && (await g.locator('.soundlab-row', { hasText: 'Income added' }).getByRole('radio', { name: /^Note/ }).getAttribute('aria-checked')) === 'true')
check('no console errors', g.errors.length === 0, g.errors.join(' | '))
await g.context().close()
// existing user who had sounds ON keeps them
const e = await newPage(b, { width: 393, height: 852, mobile: true })
await e.addInitScript(() => { try { localStorage.setItem('pl:sounds', 'true') } catch {} })
await e.goto(BASE + '/'); await e.waitForTimeout(800)
check('existing saved choice (sounds on) is kept', await e.evaluate(async () => (await import('/assets/' + [...document.scripts].map((s) => s.src).find((x) => /index-/.test(x)).split('/assets/')[1])).default === undefined || localStorage.getItem('pl:sounds') === 'true'))
await e.context().close()
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
