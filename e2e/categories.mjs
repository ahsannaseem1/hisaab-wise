// Settings → Categories: show / hide, reorder (arrows + drag), income categories. Guest only.
import { BASE, launch, newPage, settle } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const p = await newPage(b, { width: 393, height: 852, mobile: true })
const go = async (path) => { await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, path); await p.waitForTimeout(150); await settle(p) }
await p.goto(BASE + '/'); await p.waitForTimeout(1200)
await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor(); await p.waitForTimeout(800)

const names = () => p.locator('.cat-edit-row .tx-title').allInnerTexts()
const addTiles = async (type) => { await go(`/add${type ? `?type=${type}` : ''}`); return p.locator('.cat-grid .cat-tile-name').allInnerTexts() }

// ── expense categories ──
await go('/profile/categories')
let list = await names()
check('expense tab lists every category', ['Food', 'Shopping', 'Transport', 'Bills', 'Fun'].every((n) => list.includes(n)), list.join(','))
check('expense tab does not list income categories', !list.includes('Salary'))
await p.getByRole('button', { name: 'Hide Food' }).click(); await settle(p)
await p.locator('.cat-edit-row', { hasText: 'Food' }).filter({ hasText: 'Hidden' }).waitFor({ timeout: 3000 }).catch(() => {})
check('hidden category is marked', /Hidden/.test(await p.locator('.cat-edit-row', { hasText: 'Food' }).innerText()))
await p.getByRole('button', { name: 'Move Bills up' }).click(); await settle(p)
list = await names()
check('arrow moves a category up', list.indexOf('Bills') === list.indexOf('Transport') - 1, list.join(','))
let tiles = await addTiles()
check('Add screen: hidden category not offered', !tiles.includes('Food'), tiles.join(','))
check('Add screen: follows the custom order', tiles.indexOf('Bills') < tiles.indexOf('Transport'), tiles.join(','))
await go('/transactions?type=expenses')
check('hidden category transactions still listed', (await p.getByRole('tab', { name: 'Food' }).count()) > 0)
// drag the last row to the top
await go('/profile/categories')
list = await names()
const moved = list[4] // a row on screen, dragged by its handle to the top
const hb = await p.locator('.cat-edit-row').nth(4).locator('.drag-handle').boundingBox()
const top = await p.locator('.cat-edit-row').first().boundingBox()
await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await p.mouse.down()
for (let i = 1; i <= 20; i++) { await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 + (top.y - 6 - hb.y - hb.height / 2) * (i / 20)); await p.waitForTimeout(16) }
await p.mouse.up(); await p.waitForTimeout(600)
list = await names()
check('drag to reorder: row moved to the top', list[0] === moved, `${moved} → ${list.slice(0, 3).join(',')}`)
await go('/profile'); await go('/profile/categories')
check('order is kept after leaving the page', (await names())[0] === moved)
tiles = await addTiles()
check('Add screen follows the dragged order', tiles[0] === moved, tiles.slice(0, 3).join(','))
// show it again
await go('/profile/categories')
await p.getByRole('button', { name: 'Show Food' }).click(); await settle(p)
tiles = await addTiles()
check('shown again → back in the picker', tiles.includes('Food'))

// ── income categories ──
await go('/profile/categories?kind=income')
list = await names()
check('income tab: own (Salary, Freelance) + suggested (Business, Rental, Gift …)', ['Salary', 'Freelance', 'Business', 'Rental', 'Gift', 'Other'].every((n) => list.includes(n)), list.join(','))
check('income tab has no expense categories', !list.includes('Food'))
await p.getByRole('button', { name: 'Hide Rental' }).click(); await settle(p)
tiles = await addTiles('incomes')
check('income Add screen shows income categories', tiles.includes('Salary') && tiles.includes('Freelance') && !tiles.includes('Food'), tiles.join(','))
check('hidden income category not offered', !tiles.includes('Rental'))
await p.getByLabel('Amount').fill('50000'); await p.locator('#entry-title').fill('November salary bonus'); await settle(p)
check('Hisaab AI guesses Salary from the title', /Salary/.test(await p.locator('.ai-detect').innerText().catch(() => '')) && (await p.locator('.cat-tile.on .cat-tile-name').innerText()) === 'Salary')
await p.getByRole('button', { name: /Save/ }).first().click(); await p.waitForTimeout(900)
await go('/transactions?type=incomes'); await p.locator('.tx-row', { hasText: 'November salary bonus' }).first().click(); await settle(p)
check('details show the income category', await p.getByText('Income · Salary').first().waitFor({ timeout: 5000 }).then(() => true, () => false))

// a suggested income category is created on first use
await addTiles('incomes')
await p.getByLabel('Amount').fill('5000'); await p.locator('#entry-title').fill('From uncle')
await p.locator('.cat-tile', { hasText: 'Gift' }).click()
await p.getByRole('button', { name: /Save/ }).first().click(); await p.waitForTimeout(900)
await go('/profile/categories?kind=income')
check('suggested Gift became a real income category', !/Suggested/.test(await p.locator('.cat-edit-row', { hasText: 'Gift' }).innerText()))
// tapping the chosen income category again leaves it uncategorised
await addTiles('incomes')
await p.locator('.cat-tile', { hasText: 'Business' }).click(); await p.locator('.cat-tile', { hasText: 'Business' }).click()
check('income category is optional (tap again to clear)', (await p.locator('.cat-tile.on').count()) === 0)
// expense/income lists stay separate when switching type
await go('/'); await go('/add')
check('expense Add screen shows no income categories', !(await p.locator('.cat-grid .cat-tile-name').allInnerTexts()).includes('Salary'))

check('no page errors', !p.errors.filter((e) => /pageerror/.test(e)).length, p.errors.slice(0, 2).join(' | '))
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
