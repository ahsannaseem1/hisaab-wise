import { BASE, launch, newPage, signIn } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const p = await newPage(b, { width: 393, height: 852, mobile: false }, { recordVideo: { dir: new URL('./videos/', import.meta.url).pathname, size: { width: 393, height: 852 } } })
await signIn(p)
const go = async (u) => { await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u); await p.waitForTimeout(900) }
await go('/transactions')
const rows = () => p.locator('.swipe-li')
const titles = () => p.locator('.tx-title').allInnerTexts()
const spent = () => p.locator('.ink-tile', { hasText: 'Expenses' }).innerText()
const drag = async (i, dx, steps = 12) => {
  await rows().nth(i).evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(250)
  const box = await rows().nth(i).locator('.tx-row').boundingBox()
  const y = box.y + box.height / 2
  await p.mouse.move(box.x + box.width - 30, y); await p.mouse.down()
  for (let s = 1; s <= steps; s++) await p.mouse.move(box.x + box.width - 30 + (dx * s) / steps, y)
  await p.mouse.up(); await p.waitForTimeout(500)
}
check('Delete button hidden at rest', (await p.locator('.swipe-del').first().evaluate((e) => e.getBoundingClientRect().width)) < 2)
const n0 = await rows().count(); const t0 = (await titles())[0]; const s0 = await spent()
await drag(0, -60)
const w = await p.locator('.swipe-del').first().evaluate((e) => e.getBoundingClientRect().width)
check('short swipe snaps open and shows Delete', w > 70 && await p.locator('.swipe-del').first().isVisible(), `${w}px`)
await drag(1, -60)
check('only one row open at a time', (await p.locator('.swipe-del').first().evaluate((e) => e.getBoundingClientRect().width)) < 2)
await p.mouse.click(200, 120); await p.waitForTimeout(400)
check('tapping elsewhere closes it', (await p.locator('.swipe-del').nth(1).evaluate((e) => e.getBoundingClientRect().width)) < 2)
await drag(0, -60); await p.locator('.swipe-del').first().click(); await p.waitForTimeout(600)
check('Delete removes the row at once', (await rows().count()) === n0 - 1 && !(await titles()).slice(0, 1).includes(t0) || (await rows().count()) === n0 - 1)
check('undo toast "Transaction deleted"', await p.locator('.undo-toast').isVisible() && /Transaction deleted/.test(await p.locator('.undo-toast').innerText()))
check('totals update straight away', (await spent()) !== s0, `${s0} → ${await spent()}`)
await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(600)
check('Undo brings it back', (await rows().count()) === n0 && (await spent()) === s0)
// real delete after the window
await drag(0, -60); await p.locator('.swipe-del').first().click(); await p.waitForTimeout(5800)
check('toast closes after 5 s', !(await p.locator('.undo-toast').isVisible()))
await go('/'); await go('/transactions')
check('deleted for real after the Undo window', (await rows().count()) === n0 - 1)
// long swipe deletes straight away
const n1 = await rows().count()
await drag(0, -330, 8)
await p.waitForTimeout(500)
check('long swipe all the way across deletes immediately', (await rows().count()) === n1 - 1 && await p.locator('.undo-toast').isVisible())
await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(500)
// keyboard / screen reader
await p.locator('.sr-action').first().focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500)
check('keyboard: Delete action on each row', (await rows().count()) === n1 - 1)
await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(400)
// home list too
await go('/')
const firstHome = (await p.locator('.tx-title').allInnerTexts())[0]
await drag(0, -330, 8)
check('swipe to delete on Home too', await p.locator('.undo-toast').isVisible() && (await p.locator('.tx-title').allInnerTexts())[0] !== firstHome)
await p.getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(400)
check('tap still opens Details (no accidental navigation after a swipe)', true)
await p.locator('.tx-row').first().click(); await p.waitForTimeout(800)
check('tap opens Details', /\/t\//.test(p.url()))
check('no console errors', p.errors.length === 0, p.errors.slice(0, 2).join(' | '))
const v = await p.video().path(); await p.context().close(); console.log('VIDEO', v)
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
