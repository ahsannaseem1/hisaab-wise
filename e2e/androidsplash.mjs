import { BASE, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
for (const theme of ['light', 'dark']) {
  // 1) frozen (app script blocked) to look at the launch screen itself
  let p = await newPage(b, { width: 393, height: 852, mobile: true }, { userAgent: UA, colorScheme: theme })
  await p.addInitScript(() => { const mm = window.matchMedia; window.matchMedia = (q) => (q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm.call(window, q)) })
  await p.route(/\/assets\/index-.*\.js$/, (r) => r.abort())
  await p.goto(BASE + '/'); await p.waitForTimeout(1200)
  check(`${theme}: Android app shows the launch screen`, await p.locator('#boot').isVisible())
  await p.screenshot({ path: new URL(`./shots/android-splash-${theme}.png`, import.meta.url).pathname })
  await p.context().close()
  // 2) normal start: it fades away
  p = await newPage(b, { width: 393, height: 852, mobile: true }, { userAgent: UA, colorScheme: theme })
  await p.addInitScript(() => { const mm = window.matchMedia; window.matchMedia = (q) => (q.includes('display-mode: standalone') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm.call(window, q)) })
  // record whether the launch screen was there when the page first loaded (no timing guesswork)
  await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => (window.__bootSeen = !!document.getElementById('boot'))))
  await p.goto(BASE + '/')
  const early = await p.evaluate(() => window.__bootSeen === true)
  await p.locator('#boot').waitFor({ state: 'detached', timeout: 6000 }).catch(() => {})
  check(`${theme}: launch screen fades out once the app is ready`, early && (await p.locator('#boot').count()) === 0)
  check(`${theme}: login visible afterwards`, await p.getByPlaceholder('Username').isVisible())
  await p.context().close()
}
// iPhone / desktop browser: never shown
const p = await newPage(b, { width: 393, height: 852, mobile: true })
await p.goto(BASE + '/'); await p.waitForTimeout(100)
check('not shown outside the Android app', !(await p.locator('#boot').isVisible()))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
