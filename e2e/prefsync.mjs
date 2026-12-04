// Per-user settings, tested against a SIMULATED Supabase (no real account is touched).
import { BASE, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()

// fake accounts: id → { email, prefs }
const accounts = { 'u-abdullah': { email: 'abdullah.khaleeq@hisaabwise.invalid', prefs: {} }, 'u-areej': { email: 'areej@hisaabwise.invalid', prefs: { 'pl:theme': 'light', 'pl:currency': 'PKR' } } }
const pushes = []
const userJson = (id) => ({ id, aud: 'authenticated', role: 'authenticated', email: accounts[id].email, email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { prefs: accounts[id].prefs }, app_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
const CATS = ['Personal', 'Family', 'Savings', 'Others'].map((name, i) => ({ id: `c${i}`, user_id: 'x', name, color: '#2a78d6', icon: 'wallet', budget: null, sort_order: i, created_at: '2026-01-01T00:00:00Z' }))
async function fakeSupabase(page, who) {
  await page.route(/supabase\.co\/auth\/v1\/token/, (r) => r.fulfill({ json: { access_token: `fake-${who}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: userJson(who) } }))
  await page.route(/supabase\.co\/auth\/v1\/user/, async (r) => {
    if (r.request().method() === 'PUT') { const body = r.request().postDataJSON(); accounts[who].prefs = body.data.prefs; pushes.push({ who, prefs: body.data.prefs }) }
    r.fulfill({ json: userJson(who) })
  })
  await page.route(/supabase\.co\/auth\/v1\/logout/, (r) => r.fulfill({ status: 204, body: '' }))
  await page.route(/supabase\.co\/rest\/v1\//, (r) => r.fulfill({ json: /categories/.test(r.request().url()) ? CATS : [], headers: { 'content-range': '0-0/0' } }))
}
async function login(page, username) {
  await page.goto(BASE + '/'); await page.getByPlaceholder('Username').fill(username); await page.getByPlaceholder('Password').fill('x')
  await page.getByRole('button', { name: /^Sign in$/ }).click(); await page.locator('.ink-card').first().waitFor({ timeout: 15000 }); await page.waitForTimeout(1200)
}
const theme = (p) => p.evaluate(() => document.documentElement.dataset.theme)
const balanceText = (p) => p.locator('.ink-value').innerText()

// ── Device 1: Abdullah, phone already has older device-wide settings (dark, "$") ──
let p = await newPage(b, { width: 393, height: 852, mobile: true })
await p.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('pl:theme', '"dark"'); localStorage.setItem('pl:currency', '"$"'); sessionStorage.setItem('seeded', '1') } })
await fakeSupabase(p, 'u-abdullah')
await login(p, 'abdullah.khaleeq')
check('greeting uses first name "Abdullah"', /Abdullah/.test(await p.locator('.hello').innerText()) && !/abdullah\./.test(await p.locator('.hello').innerText()))
await p.goto(BASE + '/profile'); await p.waitForTimeout(1200)
check('name shown as "Abdullah Khaleeq"', (await p.locator('.profile-head h2').innerText()).trim() === 'Abdullah Khaleeq', await p.locator('.profile-head h2').innerText())
check('avatar shows initials "AK"', /AK/.test(await p.locator('.avatar-xl').innerText()))
await p.goto(BASE + '/'); await p.waitForTimeout(1000)
await p.waitForTimeout(900)
check('first sign-in: this device\'s settings became his account settings', accounts['u-abdullah'].prefs['pl:theme'] === 'dark' && accounts['u-abdullah'].prefs['pl:currency'] === '$', JSON.stringify(accounts['u-abdullah'].prefs))
// change settings → synced to his account
await p.goto(BASE + '/profile'); await p.waitForTimeout(1000)
check('Profile shows name + username', /Abdullah Khaleeq/.test(await p.locator('.profile-head').innerText()) && /@abdullah\.khaleeq/.test(await p.locator('.profile-head').innerText()))
await p.goto(BASE + '/profile/currency'); await p.waitForTimeout(800)
await p.locator('.cur-select').click(); await p.getByLabel('Search currencies').fill('euro'); await p.locator('.cur-row').first().click(); await p.waitForTimeout(300)
await p.goto(BASE + '/profile/sounds'); await p.waitForTimeout(800)
await p.getByRole('switch', { name: 'Sounds' }).click(); await p.waitForTimeout(300)
await p.locator('.soundlab-row', { hasText: 'Income added' }).getByRole('radio', { name: /Cash register/ }).click()
await p.goto(BASE + '/profile/appearance'); await p.waitForTimeout(800)
await p.getByRole('switch', { name: 'Dark mode' }).click() // → light
await p.waitForTimeout(1200)
const a = accounts['u-abdullah'].prefs
check('changes saved to his account (currency, sound, theme)', a['pl:currency'] === '€' && a['pl:sound:income'] === 'register' && a['pl:theme'] === 'light', JSON.stringify(a))
check('changes are batched (not one save per tap)', pushes.filter((x) => x.who === 'u-abdullah').length <= 5, `${pushes.length} saves`)
await p.context().close()

// ── Device 2 (fresh phone, nothing stored): Abdullah signs in → his settings follow him ──
p = await newPage(b, { width: 393, height: 852, mobile: true })
await fakeSupabase(p, 'u-abdullah')
await login(p, 'abdullah.khaleeq')
check('new device: his currency (€) follows him', /€/.test(await balanceText(p)), await balanceText(p))
check('new device: his theme (light) follows him', (await theme(p)) === 'light')
check('new device: his Sound lab choice follows him', (await p.evaluate(() => Object.entries(localStorage).find(([k]) => k.endsWith(':sound:income'))?.[1])) === '"register"')
// sign out → Areej signs in on the SAME device → she gets HER settings, not his
await p.goto(BASE + '/profile'); await p.waitForTimeout(800)
await p.getByRole('button', { name: 'Log out' }).click(); await p.getByPlaceholder('Username').waitFor()
await p.unrouteAll({ behavior: 'ignoreErrors' }); await fakeSupabase(p, 'u-areej')
await login(p, 'areej')
check("same device, Areej: sees HER currency (PKR), not Abdullah's €", /PKR/.test(await balanceText(p)) && !/€/.test(await balanceText(p)), await balanceText(p))
check('Areej greeting', /Areej/.test(await p.locator('.hello').innerText()))
check("Abdullah's account untouched by Areej's session", accounts['u-abdullah'].prefs['pl:currency'] === '€')
await p.context().close()

// ── Guest: settings never sent anywhere, wiped on exit ──
p = await newPage(b, { width: 393, height: 852, mobile: true })
const before = pushes.length
await p.goto(BASE + '/'); await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor()
await p.goto(BASE + '/profile/currency'); await p.waitForTimeout(600)
await p.locator('.cur-select').click(); await p.getByLabel('Search currencies').fill('yen'); await p.locator('.cur-row').first().click(); await p.waitForTimeout(300); await p.waitForTimeout(900)
check('guest: settings work in the tab', await p.getByRole('button', { name: /Currency: Japanese Yen/ }).isVisible())
check('guest: nothing sent to any account', pushes.length === before && p.dbCalls.length === 0, `${p.dbCalls.length} db calls`)
await p.goto(BASE + '/profile'); await p.waitForTimeout(600)
await p.getByRole('button', { name: 'Exit guest mode' }).click(); await p.waitForTimeout(500)
check('guest: settings wiped from the device on exit', (await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pl:u:guest')).length)) === 0)
check('no console errors', p.errors.length === 0, p.errors.join(' | '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
