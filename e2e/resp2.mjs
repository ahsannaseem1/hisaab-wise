import { chromium, devices } from 'playwright'
import { BASE, launch, newPage, signIn } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const PAGES = ['/', '/transactions', '/insights', '/budgets', '/goals', '/notifications', '/profile', '/profile/payments', '/loans', '/add', '/ai']
for (const [w, h] of [[320, 640], [375, 812], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]]) {
  const p = await newPage(b, { width: w, height: h, mobile: w < 900 })
  await signIn(p)
  const bad = []
  for (const path of PAGES) {
    await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, path); await p.waitForTimeout(500)
    if (!(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))) bad.push(path)
  }
  check(`${w}×${h}: no sideways scrolling on any screen`, !bad.length, bad.join(', '))
  const side = await p.locator('.sidebar').isVisible(), dock = await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }).then(() => p.waitForTimeout(400)).then(() => p.locator('.dock').isVisible())
  check(`${w}: ${w >= 1100 ? 'sidebar, no floating tab bar' : 'floating tab bar, no sidebar'}`, w >= 1100 ? side && !dock : !side && dock)
  if (w >= 1100) {
    await p.locator('.side-link', { hasText: 'Budgets' }).click(); await p.waitForTimeout(500)
    check(`${w}: sidebar navigation`, new URL(p.url()).pathname === '/budgets' && await p.locator('.side-link.on', { hasText: 'Budgets' }).isVisible())
    await p.locator('.side-ai').click(); await p.waitForTimeout(900)
    check(`${w}: AI opens as a side panel (page stays)`, await p.locator('.ai-side').isVisible() && new URL(p.url()).pathname === '/budgets')
    await p.locator('.ai-tip').getByRole('button', { name: 'Ask' }).click(); await p.waitForTimeout(2200)
    check(`${w}: "Ask" on a budget tip answers in the panel`, (await p.locator('.ai-side .ai-bubble').count()) >= 1)
    await p.locator('.ai-side').getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(700)
    check(`${w}: panel closes`, (await p.locator('.ai-side').count()) === 0)
  }
  check(`${w}: no console errors`, p.errors.length === 0, p.errors.slice(0, 2).join(' | '))
  await p.context().close()
}
// Android: touch scrolling on every screen
const ctx = await b.newContext({ ...devices['Pixel 7'], serviceWorkers: 'block' })
await ctx.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true'); sessionStorage.setItem('hw:splash', '1') } catch {} })
const p = await ctx.newPage()
await p.goto(BASE + '/'); await p.waitForTimeout(800); await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.waitForTimeout(1500)
const cdp = await ctx.newCDPSession(p)
const bad = []
for (const path of ['/', '/transactions', '/insights', '/budgets', '/goals', '/notifications', '/profile', '/loans', '/profile/payments']) {
  await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, path); await p.waitForTimeout(900)
  await p.evaluate(() => scrollTo(0, 0))
  const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  if (max < 30) continue
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 600 }] })
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 600 - 35 * i }] }); await p.waitForTimeout(16) }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(500)
  if ((await p.evaluate(() => scrollY)) < Math.min(100, max - 2)) bad.push(path)
}
check('Android: touch scrolling works on every screen', !bad.length, bad.join(', '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
