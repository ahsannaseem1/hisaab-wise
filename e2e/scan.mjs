// Receipt scanning: on the phone (guest / offline) and with Hisaab AI online (simulated Gemini).
// Uses a clean receipt image and a phone-like photo (12 MP, stored sideways + iPhone rotation tag).
import { BASE, fakeSignIn, fakeSupabase, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const file = (f) => new URL(`./${f}`, import.meta.url).pathname
const go = (p, u) => p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u)

async function scan(p, f, limit = 90000) {
  await go(p, '/scan'); await p.waitForTimeout(1200)
  const t0 = Date.now()
  await p.locator('.scan-screen input[type=file]').setInputFiles(file(f))
  await p.locator('.scan-pill').filter({ hasText: /detected|Couldn/ }).waitFor({ timeout: limit }).catch(() => {})
  const secs = (Date.now() - t0) / 1000
  const pill = await p.locator('.scan-pill').first().innerText().catch(() => '')
  const privacy = await p.locator('.scan-privacy').innerText().catch(() => '')
  await p.getByRole('button', { name: 'Use these details' }).click()
  await p.getByLabel('Amount').waitFor({ timeout: 8000 }).catch(() => {})
  await p.waitForTimeout(600)
  const out = { secs, pill, privacy, amount: await p.getByLabel('Amount').inputValue().catch(() => ''), title: await p.locator('#entry-title').inputValue().catch(() => ''), cat: await p.locator('.cat-tile.on .cat-tile-name').innerText().catch(() => '') }
  await go(p, '/'); await p.waitForTimeout(600)
  return out
}

// ── on the phone (guest) ──
{
  const p = await newPage(b, { width: 393, height: 852, mobile: true })
  await p.goto(BASE + '/'); await p.waitForTimeout(1200)
  await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor()
  for (const f of ['receipt.png', 'receipt-phone.jpg']) {
    const r = await scan(p, f)
    check(`on phone (${f}): amount 4,520`, r.amount === '4,520', JSON.stringify(r))
    check(`on phone (${f}): title = shop`, r.title === 'Imtiaz Super Market', r.title)
    check(`on phone (${f}): category guessed (Food)`, r.cat === 'Food', r.cat)
    check(`on phone (${f}): says it's read on the phone`, /privately on your phone/.test(r.privacy))
    check(`on phone (${f}): done in reasonable time`, r.secs < 60, `${r.secs.toFixed(1)}s`)
  }
  check('guest: no request to the online AI', !p.dbCalls.some((c) => /functions/.test(c)))
  await p.context().close()
}

// ── signed in, Hisaab AI online (simulated Gemini) ──
{
  const p = await newPage(b, { width: 393, height: 852, mobile: true })
  let answer = { json: { receipt: { readable: true, merchant: 'KFC Gulberg', total: 2350, date: new Date().toISOString().slice(0, 10), method: 'Credit card', category: 'Food' } } }
  const { aiCalls } = await fakeSupabase(p.context(), { ai: () => answer })
  await fakeSignIn(p)
  let r = await scan(p, 'receipt-phone.jpg')
  check('online: details from Hisaab AI fill the form', r.amount === '2,350' && r.title === 'KFC Gulberg' && r.cat === 'Food', JSON.stringify(r))
  check('online: says it is read online', /Hisaab AI online/.test(r.privacy), r.privacy)
  const sent = aiCalls[0]?.body
  check('online: photo sent as a shrunk JPEG (not 12 MP)', sent?.action === 'receipt' && sent.mime === 'image/jpeg' && sent.image.length < 1_500_000, `${sent?.image?.length} chars`)
  check('online: request is signed (only signed-in people)', /^Bearer /.test(aiCalls[0]?.auth || ''))
  check('online: fast', r.secs < 10, `${r.secs.toFixed(1)}s`)
  // the server can't help (no key yet / quota) → read on the phone instead
  answer = { status: 503, json: { error: 'not_configured' } }
  r = await scan(p, 'receipt.png')
  check('online AI unavailable → falls back to reading on the phone', r.amount === '4,520' && r.title === 'Imtiaz Super Market', JSON.stringify(r))
check('…and says it was read on the phone', /Read on your phone/.test(r.privacy), r.privacy)
  // photo the AI can't read → phone reader tries too
  answer = { json: { receipt: { readable: false } } }
  r = await scan(p, 'receipt.png')
  check('AI says unreadable → phone reader still tries', r.amount === '4,520', r.amount)
  // Online AI switched off → never sent
  await go(p, '/profile/ai'); await p.waitForTimeout(800)
  await p.getByRole('switch', { name: /Online AI/ }).click().catch(async () => p.locator('.switch-row', { hasText: 'Online AI' }).locator('button, input').first().click())
  const before = aiCalls.length
  r = await scan(p, 'receipt.png')
  check('Online AI off → photo never leaves the phone', aiCalls.length === before && r.amount === '4,520' && /privately/.test(r.privacy), `${aiCalls.length - before} calls`)
  await p.context().close()
}
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
