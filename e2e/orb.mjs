// Hisaab AI orb: it is drawn and visibly moving everywhere it appears (sign-in, tab bar, AI screen),
// in Chromium and the Safari engine, with and without Reduce Motion. Guest only.
import { chromium, webkit } from 'playwright'
import { PNG } from 'pngjs'
import { BASE } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const stats = (buf) => { const { data } = PNG.sync.read(buf); let lum = 0, n = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) { lum += (data[i] + data[i + 1] + data[i + 2]) / 3; n++ } return { lum: lum / Math.max(1, n), data } }
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]); return s / (a.length / 4) }
for (const [name, eng] of [['chromium', chromium], ['webkit', webkit]]) {
  for (const reduce of [false, true]) {
    const b = await eng.launch()
    const p = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, reducedMotion: reduce ? 'reduce' : 'no-preference' })
    await p.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true'); sessionStorage.setItem('hw:splash', '1') } catch {} })
    const tag = `${name}${reduce ? ' (Reduce Motion)' : ''}`
    const sample = async (loc, where) => {
      await loc.waitFor({ state: 'visible' })
      const a = stats(await loc.screenshot())
      await p.waitForTimeout(900)
      const c = stats(await loc.screenshot())
      const moved = diff(a.data, c.data)
      check(`${tag}: ${where} orb is drawn (chrome ball, not blank)`, a.lum > 60 && a.lum < 235, `brightness ${a.lum.toFixed(0)}`)
      check(`${tag}: ${where} orb is moving`, moved > 1.2, `change ${moved.toFixed(1)}`)
    }
    await p.goto(BASE + '/'); await p.waitForTimeout(1500)
    await sample(p.locator('.login-top .orb').first(), 'sign-in')
    await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor(); await p.waitForTimeout(1200)
    await sample(p.locator('.dock-wrap .orb').first(), 'tab bar')
    await p.evaluate(() => { history.pushState({}, '', '/ai'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(1500)
    await sample(p.locator('.orb').filter({ visible: true }).first(), 'Hisaab AI screen')
    // comes back to life after the app was in the background
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); dispatchEvent(new Event('visibilitychange')); document.dispatchEvent(new Event('visibilitychange')) })
    await p.waitForTimeout(300)
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('pageshow')) })
    await p.waitForTimeout(400)
    await sample(p.locator('.orb').filter({ visible: true }).first(), 'after returning to the app,')
    await b.close()
  }
}
console.log(`\n${ok}/${ok + fail} passed`)
