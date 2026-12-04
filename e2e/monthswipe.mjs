// Balance card: changing month slides the card and rolls the balance digits. Guest only.
import { BASE, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const p = await newPage(b, { width: 393, height: 852, mobile: true }, { reducedMotion: 'no-preference' })
await p.goto(BASE + '/'); await p.waitForTimeout(1200)
await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor(); await p.waitForTimeout(1500)
const trace = () => p.evaluate(() => { window.__f = []; const t0 = performance.now(); const loop = () => { const cards = [...document.querySelectorAll('.ink-swipe .ink-card')]; const c = cards[cards.length - 1]; window.__f.push({ t: performance.now() - t0, n: cards.length, x: cards.map((k) => k.getBoundingClientRect().left), d: [...c.querySelectorAll('.money-whole .roll-strip')].map((s) => new DOMMatrix(getComputedStyle(s).transform).m42) }); if (performance.now() - t0 < 1300) requestAnimationFrame(loop) }; requestAnimationFrame(loop) })
const label = () => p.locator('.ink-card .money-xl').first().getAttribute('aria-label')
const before = await label()
await trace(); await p.getByRole('button', { name: /Previous month/ }).first().click(); await p.waitForTimeout(1600)
let f = await p.evaluate(() => window.__f)
check('old and new card on screen together while sliding', f.some((x) => x.n === 2))
const xs = f.filter((x) => x.n === 1).map((x) => x.x[0])
check('new card slides into place', f.some((x) => x.x.some((v) => Math.abs(v - xs[xs.length - 1]) > 20)) && Math.abs(xs[xs.length - 1] - 16) < 4, xs.slice(0, 3).map(Math.round).join(','))
const moving = new Set(f.map((x) => x.d.map(Math.round).join(','))).size
check('balance digits roll (several in-between positions)', moving > 4, `${moving} distinct positions`)
const after = await label()
check('balance changed to the other month', after !== before && /Rs/.test(after), `${before} → ${after}`)
check('month label changed', /Balance · /.test(await p.locator('.ink-label').first().innerText()))
// back to this month with the swipe gesture
await trace()
// a real finger swipe (touch events), right to left across the card
await p.locator('.ink-swipe').evaluate((el) => {
  const r = el.getBoundingClientRect()
  const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: r.top + 60 })
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(r.left + r.width * 0.8)], changedTouches: [touch(r.left + r.width * 0.8)] }))
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(r.left + r.width * 0.2)] }))
})
await p.waitForTimeout(1600)
f = await p.evaluate(() => window.__f)
check('swipe left → slides again and returns to this month', f.some((x) => x.n === 2) && (await label()) === before && /Available Balance/.test(await p.locator('.ink-label').first().innerText()))
check('no page errors', !p.errors.filter((e) => /pageerror/.test(e)).length, p.errors.slice(0, 2).join(' | '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
