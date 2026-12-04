// A brand-new (empty) account: the first load creates the default categories and never errors.
// Regression test: after the income-categories update, "upsert on name" no longer exists in the DB.
import { fakeSignIn, fakeSupabase, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const p = await newPage(b, { width: 393, height: 852, mobile: true })
const { db } = await fakeSupabase(p.context(), { empty: true })
await fakeSignIn(p); await p.waitForTimeout(1500)
const toasts = await p.locator('[data-sonner-toast]').allInnerTexts()
check('no "Could not load your data"', !toasts.some((t) => /Could not load/.test(t)), toasts.join(' | '))
check('default categories created', ['Personal', 'Family', 'Savings', 'Others'].every((n) => db.categories.some((c) => c.name === n)), db.categories.map((c) => c.name).join(','))
check('each default category created once', new Set(db.categories.map((c) => c.name.toLowerCase())).size === db.categories.length)
await p.evaluate(() => { history.pushState({}, '', '/profile/categories?kind=income'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(1200)
check('income categories available (no "database update needed")', (await p.getByText('One database update needed').count()) === 0 && (await p.locator('.cat-edit-row', { hasText: 'Salary' }).count()) === 1)
// reload: categories exist now → nothing created twice
await p.reload(); await p.locator('.cat-edit-row').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(1500) // stays on this page
check('second load creates nothing extra', db.categories.length === 4, `${db.categories.length}`)
check('no page errors', !p.errors.filter((e) => /pageerror/.test(e)).length, p.errors.slice(0, 2).join(' | '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
