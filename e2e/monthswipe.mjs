// Balance card month change = a deck of cards: the old month flies off the way you swiped, the next
// one rises from the stack; whoosh (when Sounds are on). Guest only.
import { BASE, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const p = await newPage(b, { width: 393, height: 852, mobile: true }, { reducedMotion: 'no-preference' })
// count sounds: every whoosh starts a noise buffer source
await p.addInitScript(() => { window.__noise = 0; const AC = window.AudioContext || window.webkitAudioContext; if (AC) { const o = AC.prototype.createBufferSource; AC.prototype.createBufferSource = function () { window.__noise++; return o.call(this) } } })
await p.goto(BASE + '/'); await p.waitForTimeout(1200)
await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor(); await p.waitForTimeout(1500)
const trace = () => p.evaluate(() => { window.__f = []; const t0 = performance.now(); const loop = () => { const cards = [...document.querySelectorAll('.ink-swipe .ink-stack-card')]; window.__f.push({ t: performance.now() - t0, n: cards.length, x: cards.map((k) => k.getBoundingClientRect().left), s: cards.map((k) => new DOMMatrix(getComputedStyle(k).transform).a), blur: [...document.querySelectorAll('.ink-swipe .ink-card')].map((c) => getComputedStyle(c).backdropFilter || getComputedStyle(c).webkitBackdropFilter) }); if (performance.now() - t0 < 1200) requestAnimationFrame(loop) }; requestAnimationFrame(loop) })
const label = () => p.locator('.ink-card .money-xl').first().innerText()
const before = await label()

await trace(); await p.getByRole('button', { name: /Previous month/ }).first().click(); await p.waitForTimeout(1500)
let f = await p.evaluate(() => window.__f)
check('old and new card on screen together (a deck)', f.some((x) => x.n === 2))
check('going back: the old card flies off to the right', f.some((x) => x.n === 2 && x.x[0] > 150), f.filter((x) => x.n === 2).map((x) => Math.round(x.x[0])).slice(0, 6).join(','))
const sc = f.filter((x) => x.n >= 1).map((x) => x.s[x.s.length - 1])
check('the next month rises from the stack (grows to full size)', sc.some((v) => v < 0.97) && Math.abs(sc[sc.length - 1] - 1) < 0.01, sc.slice(0, 5).map((v) => v.toFixed(2)).join(','))
check('no glass blur while the cards move (keeps it smooth)', f.filter((x) => x.n === 2).every((x) => x.blur.every((b) => !b || b === 'none')))
check('settles: one card, full size, in place', f[f.length - 1].n === 1 && Math.abs(f[f.length - 1].s[0] - 1) < 0.01 && Math.abs(f[f.length - 1].x[0] - 16) < 4, JSON.stringify(f[f.length - 1]))
const after = await label()
check('balance changed to the other month', after !== before, `${before} → ${after}`)
check('month label + pill changed together', /Balance · /.test(await p.locator('.ink-label').first().innerText()) && /Nov|Oct|Sep|Dec|Jan/.test(await p.locator('.month-pill').innerText()))
check('Sounds off (default): no whoosh', (await p.evaluate(() => window.__noise)) === 0)

// forward, with a real finger swipe (touch events), right to left
await trace()
await p.locator('.ink-swipe').evaluate((el) => {
  const r = el.getBoundingClientRect()
  const touch = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: r.top + 60 })
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(r.left + r.width * 0.8)], changedTouches: [touch(r.left + r.width * 0.8)] }))
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(r.left + r.width * 0.2)] }))
})
await p.waitForTimeout(1500)
f = await p.evaluate(() => window.__f)
check('swipe left: the old card flies off to the left', f.some((x) => x.n === 2 && x.x[0] < -150))
check('…and returns to this month', (await label()) === before && /Available Balance/.test(await p.locator('.ink-label').first().innerText()))
check('the rest of the page follows (transactions of this month)', /This Month|Transactions/.test(await p.locator('.home-tx').innerText()))

// Sounds on → whoosh on month change
await p.evaluate(() => { history.pushState({}, '', '/profile/sounds'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(900)
await p.getByRole('switch').first().click(); await p.waitForTimeout(300)
await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(1200)
const n0 = await p.evaluate(() => window.__noise)
await p.getByRole('button', { name: /Previous month/ }).first().click(); await p.waitForTimeout(800)
check('Sounds on: whoosh plays on month change', (await p.evaluate(() => window.__noise)) - n0 >= 2, `${(await p.evaluate(() => window.__noise)) - n0} noise layers`)
check('no page errors', !p.errors.filter((e) => /pageerror/.test(e)).length, p.errors.slice(0, 2).join(' | '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
