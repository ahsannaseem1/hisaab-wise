// Offline mode + auto sync, against a SIMULATED Supabase (an in-memory database; no real account).
import { BASE, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()

const UID = 'u-ahsan'
const today = new Date().toISOString().slice(0, 10)
const db = {
  categories: ['Personal', 'Family', 'Savings', 'Others'].map((name, i) => ({ id: `c${i}`, user_id: UID, name, color: '#2a78d6', icon: 'wallet', budget: null, sort_order: i, created_at: '2026-01-01T00:00:00Z' })),
  expenses: [{ id: 'e-server', user_id: UID, title: 'Groceries', amount: 1500, spent_on: today, month: today.slice(0, 7), category_id: 'c0', created_at: '2026-01-01T00:00:00Z' }],
  incomes: [],
  loans: [],
  goals: [],
  goal_contributions: [],
}
const log = []
let tokenExpired = false
const userJson = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ahsan@hisaabwise.invalid', user_metadata: { prefs: { 'pl:theme': 'light' } }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const filterId = (url) => new URL(url).searchParams.get('id')?.replace(/^eq\./, '')
async function fake(page) {
  await page.route(/supabase\.co\/auth\/v1\/token/, (r) => r.fulfill({ json: { access_token: 'fake', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + (tokenExpired ? -10 : 3600), refresh_token: 'r', user: userJson } }))
  await page.route(/supabase\.co\/auth\/v1\/user/, (r) => r.fulfill({ json: userJson }))
  await page.route(/supabase\.co\/auth\/v1\/logout/, (r) => r.fulfill({ status: 204, body: '' }))
  await page.route(/supabase\.co\/rest\/v1\//, async (r) => {
    const req = r.request(), url = req.url(), m = req.method()
    const table = new URL(url).pathname.split('/').pop()
    const single = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '')
    if (m === 'GET') return r.fulfill({ json: db[table], headers: { 'content-range': `0-${db[table].length}/*` } })
    if (m === 'POST') {
      const body = req.postDataJSON(); const rows = Array.isArray(body) ? body : [body]
      const out = rows.map((row) => {
        const existing = db[table].find((x) => x.id === row.id)
        if (existing) { Object.assign(existing, row); return existing }
        const saved = { id: row.id || `srv-${Math.random().toString(36).slice(2)}`, user_id: UID, created_at: new Date().toISOString(), ...row }
        db[table].unshift(saved); return saved
      })
      log.push(`${m} ${table} ${out.map((x) => x.title || x.name).join(',')}`)
      return r.fulfill({ status: 201, json: single ? out[0] : out })
    }
    const id = filterId(url)
    if (m === 'PATCH') {
      const row = db[table].find((x) => x.id === id); if (row) Object.assign(row, req.postDataJSON())
      log.push(`PATCH ${table} ${id}`)
      return r.fulfill({ json: single ? row : row ? [row] : [] })
    }
    if (m === 'DELETE') { db[table] = db[table].filter((x) => x.id !== id); log.push(`DELETE ${table} ${id}`); return r.fulfill({ status: 204, body: '' }) }
    r.fulfill({ status: 400, json: {} })
  })
}

const p = await newPage(b, { width: 393, height: 852, mobile: true }, { reducedMotion: 'no-preference' })
const ctx = p.context()
await fake(p)
await p.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true') } catch {} }); await p.goto(BASE + '/'); await p.waitForTimeout(1800); await p.getByPlaceholder('Username').fill('ahsan'); await p.getByPlaceholder('Password').fill('x')
await p.getByRole('button', { name: /^Sign in$/ }).click(); await p.locator('.ink-card').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(1500)
check('online: server data shown', await p.locator('.tx-title', { hasText: 'Groceries' }).isVisible())

async function addExpense(title, amount) {
  await p.getByRole('link', { name: 'Add' }).click(); await p.waitForTimeout(500)
  await p.getByLabel('Amount').fill(String(amount)); await p.locator('#entry-title').fill(title)
  await p.locator('.cat-tile', { hasText: 'Personal' }).click()
  await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(900)
  await p.getByRole('button', { name: 'Back to Home' }).click(); await p.waitForTimeout(900)
}

// ── go offline ──
await ctx.setOffline(true); await p.waitForTimeout(500)
check('offline banner appears', await p.locator('.sync-banner.is-offline').isVisible())
const before = log.length
await addExpense('Chai offline', 250)
check('offline: new expense shows right away', await p.locator('.tx-title', { hasText: 'Chai offline' }).isVisible())
check('offline: marked "Not synced"', await p.locator('.tx-row', { hasText: 'Chai offline' }).locator('.pending-tag').isVisible())
check('offline: banner counts 1 change', /1 change/.test(await p.locator('.sync-banner').innerText()), await p.locator('.sync-banner').innerText())
// edit the server row offline
await p.locator('.tx-row', { hasText: 'Groceries' }).click(); await p.waitForTimeout(600)
await p.getByRole('button', { name: /Edit transaction/ }).click(); await p.waitForTimeout(500)
await p.locator('#entry-title').fill('Groceries (edited offline)')
await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(600)
await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(600)
check('offline: edit shows right away', await p.locator('.tx-title', { hasText: 'Groceries (edited offline)' }).isVisible())
// add + delete another one offline (should never reach the server)
await addExpense('Typo entry', 99)
await p.locator('.tx-row', { hasText: 'Typo entry' }).click(); await p.waitForTimeout(600)
await p.getByRole('button', { name: 'Delete' }).click(); await p.getByRole('button', { name: /Tap again to delete/ }).click(); await p.waitForTimeout(800)
await p.waitForTimeout(5600) // the Undo window has to pass before a delete is queued
check('offline: deleted entry gone', !(await p.locator('.tx-title', { hasText: 'Typo entry' }).isVisible()))
check('offline: nothing reached the server', log.length === before, log.slice(before).join(' | '))
const outbox = await p.evaluate((u) => JSON.parse(localStorage.getItem(`hw:outbox:${u}`) || '[]'), UID)
check('outbox holds 2 changes (add + edit; add-then-delete cancelled out)', outbox.length === 2, JSON.stringify(outbox.map((o) => o.op)))

// ── app closed & reopened while still offline ──
tokenExpired = true // the sign-in token needs renewing, which can't happen offline
await p.evaluate((u) => { const k = Object.keys(localStorage).find((x) => /auth-token/.test(x)); const s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now() / 1000) - 60; localStorage.setItem(k, JSON.stringify(s)) }, UID)
await p.reload().catch(() => {})
await p.waitForTimeout(500)
const offlineReload = await p.locator('body').innerText().catch(() => '')
// (service workers are blocked in tests, so the page itself can't load offline here – go online for the
//  HTML only, block Supabase, and check the app opens signed in from its saved copy)
await ctx.setOffline(false)
await p.route(/supabase\.co/, (r) => r.abort('internetdisconnected'))
await p.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => window.__online ?? false }))
await p.goto(BASE + '/'); await p.waitForTimeout(2500)
console.log('DEBUG body:', (await p.locator('body').innerText()).slice(0, 200).replace(/\n/g, ' / '))
console.log('DEBUG keys:', await p.evaluate(() => Object.keys(localStorage).join(',')))
console.log('DEBUG errors:', p.errors.slice(-5).join(' | '))
check('reopened offline: still signed in (not the login screen)', await p.locator('.ink-card').first().isVisible(), offlineReload.slice(0, 60))
check('reopened offline: saved data + pending change shown', (await p.locator('.tx-title', { hasText: 'Chai offline' }).isVisible()) && (await p.locator('.tx-title', { hasText: 'Groceries (edited offline)' }).isVisible()))
check('reopened offline: banner still says offline', await p.locator('.sync-banner.is-offline').isVisible())

// ── back online → automatic sync ──
tokenExpired = false
await p.unrouteAll({ behavior: 'ignoreErrors' }); await fake(p)
await p.evaluate(() => { window.__online = true; window.dispatchEvent(new Event('online')) })
await p.waitForTimeout(4000)
check('online again: the add reached the server', db.expenses.some((e) => e.title === 'Chai offline' && e.amount === 250), log.slice(before).join(' | '))
check('online again: the edit reached the server', db.expenses.some((e) => e.id === 'e-server' && e.title === 'Groceries (edited offline)'))
check('online again: the cancelled entry never reached the server', !db.expenses.some((e) => e.title === 'Typo entry'))
check('online again: outbox empty', (await p.evaluate((u) => JSON.parse(localStorage.getItem(`hw:outbox:${u}`) || '[]').length, UID)) === 0)
check('online again: "Not synced" tags gone', (await p.locator('.pending-tag').count()) === 0)
check('online again: banner gone', !(await p.locator('.sync-banner').isVisible()))
check('"All changes synced" toast', await p.getByText('All changes synced').isVisible().catch(() => false))
check('no duplicates on the server', db.expenses.filter((e) => e.title === 'Chai offline').length === 1)

// ── retry safety: send the same queued add twice → still one row ──
const dupBefore = db.expenses.length
await p.evaluate(() => { window.__online = false; window.dispatchEvent(new Event('offline')) })
await p.route(/supabase\.co\/rest/, (r) => r.abort('internetdisconnected'))
await addExpense('Fuel', 3000)
await p.unrouteAll({ behavior: 'ignoreErrors' }); await fake(p)
await p.evaluate(() => { window.__online = true; window.dispatchEvent(new Event('online')) })
await p.waitForTimeout(3500)
check('second offline add synced once', db.expenses.filter((e) => e.title === 'Fuel').length === 1 && db.expenses.length === dupBefore + 1)

// ── guest: never queues, never syncs ──
const g = await newPage(b, { width: 393, height: 852, mobile: true })
await g.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true') } catch {} }); await g.goto(BASE + '/'); await g.waitForTimeout(1800); await g.getByRole('button', { name: /Try it as a guest/ }).click(); await g.locator('.ink-card').first().waitFor()
await g.context().setOffline(true); await g.waitForTimeout(300)
check('guest: no offline banner/outbox (guest data never syncs)', (await g.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('hw:')).length)) === 0 && g.dbCalls.length === 0)
await g.context().close()

const errs = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|Failed to load resource/.test(e))
check('no unexpected console errors', errs.length === 0, errs.slice(0, 3).join(' | '))
await p.screenshot({ path: new URL('./shots/offline-end.png', import.meta.url).pathname })
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
