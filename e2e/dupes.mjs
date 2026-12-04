// Hunting duplicate transactions in offline mode – simulated Supabase (no real account).
import { BASE, launch } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const UID = 'u-test'
const today = new Date().toISOString().slice(0, 10)
const db = {
  categories: ['Personal', 'Family', 'Savings', 'Others'].map((name, i) => ({ id: `c${i}`, user_id: UID, name, color: '#2a78d6', icon: 'wallet', budget: null, sort_order: i, created_at: '2026-01-01T00:00:00Z' })),
  expenses: [{ id: 'e-server', user_id: UID, title: 'Groceries', amount: 1500, spent_on: today, month: today.slice(0, 7), category_id: 'c0', created_at: '2026-01-01T00:00:00Z' }],
  incomes: [], loans: [], goals: [], goal_contributions: [],
}
const log = []
let loseResponse = false // the server saves the row, but the reply never reaches the phone
let slowPost = 0
const userJson = { id: UID, aud: 'authenticated', role: 'authenticated', email: 't@hisaabwise.invalid', user_metadata: { prefs: { 'pl:theme': 'light' } }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const filterId = (url) => new URL(url).searchParams.get('id')?.replace(/^eq\./, '')
async function fake(ctx) {
  await ctx.route(/supabase\.co\/auth\/v1\/token/, (r) => r.fulfill({ json: { access_token: 'fake', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: userJson } }))
  await ctx.route(/supabase\.co\/auth\/v1\/user/, (r) => r.fulfill({ json: userJson }))
  await ctx.route(/supabase\.co\/rest\/v1\//, async (r) => {
    const req = r.request(), url = req.url(), m = req.method()
    const table = new URL(url).pathname.split('/').pop()
    const single = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '')
    if (m === 'GET') return r.fulfill({ json: db[table], headers: { 'content-range': `0-${db[table].length}/*` } })
    if (m === 'POST') {
      if (slowPost) await new Promise((res) => setTimeout(res, slowPost))
      const upsert = /merge-duplicates/.test(req.headers()['prefer'] || '')
      const body = req.postDataJSON(); const rows = Array.isArray(body) ? body : [body]
      for (const row of rows) if (!upsert && row.id && db[table].some((x) => x.id === row.id)) return r.fulfill({ status: 409, json: { code: '23505', message: 'duplicate key value violates unique constraint' } })
      const out = rows.map((row) => {
        const existing = db[table].find((x) => x.id === row.id)
        if (existing) { Object.assign(existing, row); return existing }
        const saved = { id: row.id || `srv-${Math.random().toString(36).slice(2)}`, user_id: UID, created_at: new Date().toISOString(), ...row }
        db[table].unshift(saved); return saved
      })
      log.push(`POST${upsert ? '(upsert)' : ''} ${table} ${out.map((x) => x.title || x.name).join(',')}`)
      if (loseResponse) return r.abort('internetdisconnected')
      return r.fulfill({ status: 201, json: single ? out[0] : out })
    }
    const id = filterId(url)
    if (m === 'PATCH') { const row = db[table].find((x) => x.id === id); if (row) Object.assign(row, req.postDataJSON()); return r.fulfill({ json: single ? row : row ? [row] : [] }) }
    if (m === 'DELETE') { db[table] = db[table].filter((x) => x.id !== id); return r.fulfill({ status: 204, body: '' }) }
    r.fulfill({ status: 400, json: {} })
  })
}
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
await ctx.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true'); sessionStorage.setItem('hw:splash', '1') } catch {} })
await ctx.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => window.__online ?? true }))
await fake(ctx)
const p = await ctx.newPage()
const errs = []; p.on('pageerror', (e) => errs.push(e.message))
await p.goto(BASE + '/'); await p.waitForTimeout(1500)
await p.getByPlaceholder('Username').fill('tester'); await p.getByPlaceholder('Password').fill('x')
await p.getByRole('button', { name: /^Sign in$/ }).click(); await p.locator('.ink-card').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(1200)

const blockRest = (pg) => pg.route(/supabase\.co\/rest/, (r) => r.abort('internetdisconnected'))
const offline = async (pg) => { await blockRest(pg); await pg.evaluate(() => { window.__online = false; dispatchEvent(new Event('offline')) }) }
const online = async (pg) => { await pg.unroute(/supabase\.co\/rest/); await pg.evaluate(() => { window.__online = true; dispatchEvent(new Event('online')) }) }
const ui = (pg, t) => pg.locator('.home-screen .tx-title, .tx-title').filter({ hasText: new RegExp(`^${t}$`) }).count()
const server = (t) => db.expenses.filter((e) => e.title === t).length
async function fillAdd(pg, title, amount) {
  await pg.goto(BASE + '/add'); await pg.waitForTimeout(700)
  await pg.getByLabel('Amount').fill(String(amount)); await pg.locator('#entry-title').fill(title)
  await pg.locator('.cat-tile', { hasText: 'Personal' }).click()
}
const home = async (pg) => { await pg.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await pg.waitForTimeout(900) }

// 1. offline, double-tap Save
await offline(p)
await fillAdd(p, 'DoubleTap', 111)
const btn = p.getByRole('button', { name: 'Save Transaction' })
await btn.evaluate((el) => { el.click(); el.click() }); await p.waitForTimeout(900)
await home(p)
const ob1 = await p.evaluate((u) => JSON.parse(localStorage.getItem(`hw:outbox:${u}`) || '[]').filter((o) => o.row?.title === 'DoubleTap').length, UID)
check('1 double-tap offline → 1 queued', ob1 === 1, `queued ${ob1}, ui ${await ui(p, 'DoubleTap')}`)

// 2. offline add, reload (still offline), then online
await fillAdd(p, 'Reloaded', 222); await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(900)
await p.evaluate(() => { history.pushState({}, '', '/'); }); await p.reload(); await p.waitForTimeout(500); await offline(p); await p.waitForTimeout(1500)
check('2 reload offline: shown once', (await ui(p, 'Reloaded')) === 1, `ui ${await ui(p, 'Reloaded')}`)
await online(p); await p.waitForTimeout(4000)
check('2 after sync: server once', server('Reloaded') === 1 && server('DoubleTap') === 1, `Reloaded ${server('Reloaded')} DoubleTap ${server('DoubleTap')}`)
check('2 after sync: ui once', (await ui(p, 'Reloaded')) === 1 && (await ui(p, 'DoubleTap')) === 1, `ui R ${await ui(p, 'Reloaded')} D ${await ui(p, 'DoubleTap')}`)

// 3. lost response online
loseResponse = true
await fillAdd(p, 'LostReply', 333); await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(1200)
loseResponse = false
await home(p); await p.waitForTimeout(4000)
check('3 lost reply: server once', server('LostReply') === 1, `server ${server('LostReply')} · ${log.slice(-4).join(' | ')}`)
check('3 lost reply: ui once', (await ui(p, 'LostReply')) === 1, `ui ${await ui(p, 'LostReply')}`)

// 4. two tabs, offline add, back online in both
const p2 = await ctx.newPage(); await p2.goto(BASE + '/'); await p2.waitForTimeout(2000)
await offline(p); await offline(p2)
await fillAdd(p, 'TwoTabs', 444); await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(900)
slowPost = 600
await online(p); await online(p2); await p.waitForTimeout(5000)
slowPost = 0
check('4 two tabs: server once', server('TwoTabs') === 1, `server ${server('TwoTabs')}`)
await home(p); await p2.reload(); await p2.waitForTimeout(2000)
check('4 two tabs: ui once in both', (await ui(p, 'TwoTabs')) === 1 && (await ui(p2, 'TwoTabs')) === 1, `ui ${await ui(p, 'TwoTabs')}/${await ui(p2, 'TwoTabs')}`)
await p2.close()

// 5. add while a sync is running
await offline(p)
await fillAdd(p, 'Queued1', 555); await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(800)
slowPost = 1500
await online(p); await p.waitForTimeout(300)
await fillAdd(p, 'DuringSync', 666); await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(800)
await home(p); await p.waitForTimeout(6000); slowPost = 0
check('5 during sync: server once each', server('Queued1') === 1 && server('DuringSync') === 1, `Q ${server('Queued1')} D ${server('DuringSync')}`)
check('5 during sync: ui once each', (await ui(p, 'Queued1')) === 1 && (await ui(p, 'DuringSync')) === 1, `ui Q ${await ui(p, 'Queued1')} D ${await ui(p, 'DuringSync')}`)

// 6. offline, edit a row added offline, back online
await offline(p)
await fillAdd(p, 'EditMe', 777); await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(800)
await home(p)
await p.locator('.tx-row', { hasText: 'EditMe' }).first().click(); await p.waitForTimeout(600)
await p.getByRole('button', { name: /Edit transaction/ }).click(); await p.waitForTimeout(500)
await p.locator('#entry-title').fill('Edited'); await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(700)
await online(p); await home(p); await p.waitForTimeout(4000)
check('6 edit offline add: server once', server('Edited') === 1 && server('EditMe') === 0, `Edited ${server('Edited')} EditMe ${server('EditMe')}`)
check('6 edit offline add: ui once', (await ui(p, 'Edited')) === 1 && (await ui(p, 'EditMe')) === 0)

const ids = db.expenses.map((e) => e.id); check('no duplicate ids on server', new Set(ids).size === ids.length)
check('no page errors', !errs.length, errs.slice(0, 2).join(' | '))
console.log('log:', log.join(' | '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
