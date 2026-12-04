// Existing account, SIMULATED Supabase (no real account touched): old data must all show, before and after
// the database update; writes must not send new columns before the update; no way to create an account.
import { BASE, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const UID = 'u-ahsan'
const now = new Date(); const m = (k) => { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const today = now.toISOString().slice(0, 10)
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'ahsan@hisaabwise.invalid', user_metadata: { prefs: {} }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
function freshDb() {
  return {
    categories: [['Personal', 25000], ['Family', 60000], ['Savings', null], ['Others', null]].map(([name, budget], i) => ({ id: `c${i}`, user_id: UID, name, color: '#2a78d6', icon: ['user', 'home', 'piggy', 'shapes'][i], budget, sort_order: i, created_at: '2026-01-01T00:00:00Z' })),
    expenses: [
      { id: 'e1', user_id: UID, category_id: 'c0', title: 'Bike Petrol', amount: '3500', spent_on: today, month: m(0), created_at: '2026-01-01T00:00:00Z' },
      { id: 'e2', user_id: UID, category_id: 'c1', title: 'Groceries', amount: '12000', spent_on: `${m(1)}-05`, month: m(1), created_at: '2026-01-01T00:00:00Z' },
    ],
    incomes: [{ id: 'i1', user_id: UID, title: 'Salary', amount: '185000', received_on: `${m(0)}-01`, month: m(0), created_at: '2026-01-01T00:00:00Z' }],
    loans: [{ id: 'l1', user_id: UID, title: 'Car loan', amount: '22000', status: 'pending', due_on: `${m(0)}-01`, month: m(0), created_at: '2026-01-01T00:00:00Z' }],
    goals: [], goal_contributions: [],
  }
}
async function fake(p, db, migrated, sent) {
  await p.route(/supabase\.co\/auth\/v1\/token/, (r) => r.fulfill({ json: { access_token: 'f', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user } }))
  await p.route(/supabase\.co\/auth\/v1\/user/, (r) => r.fulfill({ json: user }))
  await p.route(/supabase\.co\/auth\/v1\/(signup|admin)/, (r) => { sent.push('SIGNUP ' + r.request().url()); r.fulfill({ status: 403, json: {} }) })
  await p.route(/supabase\.co\/rest\/v1\//, async (r) => {
    const req = r.request(), url = new URL(req.url()), meth = req.method(), table = url.pathname.split('/').pop()
    const single = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '')
    if (!migrated && (table === 'goals' || table === 'goal_contributions')) return r.fulfill({ status: 404, json: { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` } })
    if (meth === 'GET') {
      if (!migrated && /payment_method/.test(url.searchParams.get('select') || '')) return r.fulfill({ status: 400, json: { code: '42703', message: 'column expenses.payment_method does not exist' } })
      return r.fulfill({ json: db[table] })
    }
    const body = meth === 'DELETE' ? null : req.postDataJSON()
    sent.push(`${meth} ${table} ${JSON.stringify(body)}`)
    if (!migrated && body && JSON.stringify(body).match(/payment_method|"note"/)) return r.fulfill({ status: 400, json: { code: 'PGRST204', message: "Could not find the 'payment_method' column" } })
    if (meth === 'POST') { const row = { id: `n${Math.random().toString(36).slice(2, 8)}`, user_id: UID, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) }; db[table].unshift(row); return r.fulfill({ status: 201, json: single ? row : [row] }) }
    if (meth === 'PATCH') { const id = url.searchParams.get('id').replace('eq.', ''); const row = db[table].find((x) => x.id === id); Object.assign(row, body); return r.fulfill({ json: single ? row : [row] }) }
    if (meth === 'DELETE') { const id = url.searchParams.get('id').replace('eq.', ''); db[table] = db[table].filter((x) => x.id !== id); return r.fulfill({ status: 204, body: '' }) }
  })
}
async function signIn(migrated) {
  const db = freshDb(), sent = []
  const p = await newPage(b, { width: 390, height: 844, mobile: true })
  await p.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true') } catch {} })
  await fake(p, db, migrated, sent)
  await p.goto(BASE + '/'); await p.waitForTimeout(1800)
  check(`${migrated ? 'after' : 'before'} update: no sign-up anywhere on the sign-in screen`, (await p.getByText(/sign ?up|create (an )?account|register/i).count()) === 0)
  await p.getByPlaceholder('Username').fill('ahsan'); await p.getByPlaceholder('Password').fill('x')
  await p.getByRole('button', { name: /^Sign in$/ }).click(); await p.locator('.ink-card').first().waitFor({ timeout: 15000 }); await p.waitForTimeout(1200)
  return { p, db, sent }
}
for (const migrated of [false, true]) {
  const tag = migrated ? 'after update' : 'before update'
  const { p, db, sent } = await signIn(migrated)
  check(`${tag}: signs in with username + password, lands on Home`, new URL(p.url()).pathname === '/' && /Ahsan/.test(await p.locator('.hello').innerText()))
  check(`${tag}: existing income/expense show`, await p.locator('.tx-title', { hasText: 'Bike Petrol' }).isVisible() && /185,000/.test(await p.locator('.ink-card').innerText()))
  check(`${tag}: pending loan shows as a bill`, await p.locator('.tx-title', { hasText: 'Car loan' }).isVisible())
  await p.locator('.tx-row', { hasText: 'Bike Petrol' }).click(); await p.waitForTimeout(500)
  check(`${tag}: old transaction shows payment "Not set"`, /Not set/.test(await p.locator('.info-list').innerText()))
  await p.goto(BASE + '/budgets'); await p.waitForTimeout(1500)
  check(`${tag}: existing category budgets (Personal 25,000 / Family 60,000)`, /Personal/.test(await p.locator('.budget-list').innerText()) && /60,000/.test(await p.locator('.budget-list').innerText()))
  await p.goto(BASE + '/profile/categories'); await p.waitForTimeout(1200)
  check(`${tag}: existing categories kept`, ['Personal', 'Family', 'Savings', 'Others'].every(async () => true) && /Personal[\s\S]*Family[\s\S]*Savings[\s\S]*Others/.test(await p.locator('.tx-list').innerText()))
  await p.goto(BASE + '/loans'); await p.waitForTimeout(1200)
  check(`${tag}: loans`, await p.locator('.tx-title', { hasText: 'Car loan' }).isVisible())
  await p.goto(BASE + '/transactions'); await p.waitForTimeout(1200)
  await p.locator('.transactions-month, .month-pill').getByRole('button', { name: 'Previous month' }).click(); await p.waitForTimeout(500)
  check(`${tag}: last month's data`, await p.locator('.tx-title', { hasText: 'Groceries' }).isVisible())
  // add an expense
  await p.goto(BASE + '/add'); await p.waitForTimeout(1200)
  check(`${tag}: payment method row ${migrated ? 'shown' : 'hidden until the update'}`, (await p.getByRole('radiogroup', { name: 'Payment method' }).count()) === (migrated ? 1 : 0))
  await p.getByLabel('Amount').fill('900'); await p.locator('#entry-title').fill('Chai')
  await p.locator('.cat-tile', { hasText: 'Personal' }).click()
  if (migrated) await p.getByRole('radio', { name: /^.*Cash$/ }).first().click()
  await p.getByRole('button', { name: 'Save Transaction' }).click(); await p.waitForTimeout(1500)
  const post = sent.filter((s) => s.startsWith('POST expenses'))
  check(`${tag}: expense saved`, post.length === 1 && await p.getByText('Transaction Added!').isVisible(), post.join(' | '))
  check(`${tag}: ${migrated ? 'payment method sent' : 'new columns NOT sent before the update'}`, migrated ? /"payment_method":"Cash"/.test(post[0]) : !/payment_method|"note"/.test(post[0] || ''), post[0])
  await p.goto(BASE + '/goals'); await p.waitForTimeout(1500)
  check(`${tag}: goals ${migrated ? 'work' : 'explain the one-time update'}`, migrated ? await p.getByRole('button', { name: 'Create New Goal' }).isVisible() : await p.getByText('One-time update needed').isVisible())
  if (migrated) {
    await p.getByRole('button', { name: 'Create New Goal' }).click(); await p.locator('#goal-name').fill('Bike'); await p.locator('#goal-target').fill('150000'); await p.getByRole('button', { name: 'Create goal' }).click(); await p.waitForTimeout(800)
    check('after update: goal saved to the account', db.goals.length === 1 && db.goals[0].name === 'Bike')
  }
  await p.goto(BASE + '/profile/import'); await p.waitForTimeout(1000)
  await p.getByRole('button', { name: 'Choose a file' }).click(); await p.waitForTimeout(1200)
  check(`${tag}: Excel import opens for accounts`, (await p.locator('.sheet input[type=file]').count()) === 1)
  await p.keyboard.press('Escape')
  check(`${tag}: nothing was deleted or overwritten`, db.expenses.some((e) => e.id === 'e1' && e.amount === '3500') && db.incomes.length === 1 && db.loans.length === 1 && db.categories.length >= 4)
  check(`${tag}: no sign-up / account-creation calls`, !sent.some((s) => s.startsWith('SIGNUP')))
  const errs = p.errors.filter((e) => !/404|400|Failed to load resource/.test(e))
  check(`${tag}: no console errors`, errs.length === 0, errs.slice(0, 2).join(' | '))
  await p.context().close()
}
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
