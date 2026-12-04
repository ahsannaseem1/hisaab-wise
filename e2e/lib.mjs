import fs from 'node:fs'
import { chromium, webkit } from 'playwright'

export const BASE = process.env.BASE || 'http://localhost:4173'
export const SHOTS = new URL('./shots/', import.meta.url).pathname
fs.mkdirSync(SHOTS, { recursive: true })

// Tests never use a real account: they run as a guest (data in memory only) or against a
// simulated Supabase (page.route). Nothing here can reach the real database.
export const GUEST = true

export const VIEWPORTS = [
  { name: 'phone-320', width: 320, height: 568, mobile: true },
  { name: 'phone-375', width: 375, height: 667, mobile: true },
  { name: 'phone-414', width: 414, height: 896, mobile: true },
  { name: 'tablet-768', width: 768, height: 1024, mobile: true },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
]

export async function launch() {
  return process.env.ENGINE === 'webkit' ? webkit.launch() : chromium.launch()
}

export async function newPage(browser, vp = VIEWPORTS[5], allOpts = {}) {
  const { onboarding, splash, ...opts } = allOpts
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: !!vp.mobile,
    hasTouch: !!vp.mobile,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    ...opts,
  })
  // Onboarding is shown once per device; most tests start at the sign-in screen (set FRESH=1 to see it)
  if (!process.env.FRESH && !onboarding) await ctx.addInitScript(() => { try { localStorage.setItem('pl:onboarded', 'true') } catch {} })
  // the launch splash shows once per app start; skip it unless a test wants to see it
  if (!splash && !onboarding) await ctx.addInitScript(() => { try { sessionStorage.setItem('hw:splash', '1') } catch {} })
  const page = await ctx.newPage()
  page.errors = []
  page.dbCalls = []
  page.on('request', (r) => /supabase\.co\/(rest|auth)\//.test(r.url()) && page.dbCalls.push(`${r.method()} ${r.url().split('.co')[1].split('?')[0]}`))
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text() + ' @ ' + (m.location()?.url || '')))
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message))
  return page
}

export async function signIn(page) {
  await page.goto(BASE + '/')
  await page.getByRole('button', { name: /Try it as a guest/ }).click()
  await page.locator('.ink-card').first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(800)
}




/** Elements that stick out past the viewport or overlap horizontally. */
export async function layoutIssues(page) {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth
    const issues = []
    if (document.documentElement.scrollWidth > W + 1) issues.push(`page scrolls sideways: scrollWidth ${document.documentElement.scrollWidth} > ${W}`)
    const seen = new Set()
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      // skip things inside horizontal scrollers (intentional)
      let p = el.parentElement, scroller = false
      while (p) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) { scroller = true; break } p = p.parentElement }
      if (scroller) continue
      if (r.right > W + 1 || r.left < -1) {
        const id = el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.split(' ')[0] : el.tagName.toLowerCase()
        if (!seen.has(id)) { seen.add(id); issues.push(`${id} overflows (${Math.round(r.left)}→${Math.round(r.right)} of ${W})`) }
      }
    }
    // text clipped inside its own box
    for (const el of document.querySelectorAll('strong, .entry-title, .cat-card-name, .hero-value, h1, h2, h3, button')) {
      const cs = getComputedStyle(el)
      if (cs.textOverflow === 'ellipsis') continue
      if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible') issues.push(`clipped text: ${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} "${el.textContent.trim().slice(0, 30)}"`)
    }
    // tap targets < 32px on touch layouts
    return issues
  })
}

// ── Guest mode: "database" helpers act on the tab's in-browser guest data instead ──
// (so tests written against Supabase keep working while sending NOTHING to the database)
function matchRow(row, params) {
  for (const [k, v] of params) {
    if (k === 'select' || k === 'order' || k === 'limit') continue
    const [op, ...rest] = v.split('.'); const val = rest.join('.')
    const cell = String(row[k] ?? '')
    if (op === 'eq' && cell !== val) return false
    if (op === 'like' && !new RegExp('^' + val.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(cell)) return false
    if (op === 'ilike' && !new RegExp('^' + val.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(cell)) return false
    if (op === 'not' && v === 'not.is.null' && row[k] == null) return false
  }
  return true
}
async function guestRest(page, path, init = {}) {
  const [table, qs = ''] = path.split('?')
  const params = [...new URLSearchParams(qs)]
  const method = init.method || 'GET'
  const body = init.body ? JSON.parse(init.body) : null
  const res = await page.evaluate(({ table, params, method, body, src }) => {
    const matchRow = new Function('return ' + src)()
    const d = JSON.parse(sessionStorage.getItem('pl:guest-data') || '{"categories":[],"expenses":[],"incomes":[],"loans":[]}')
    const rows = d[table] || []
    if (method === 'DELETE') { d[table] = rows.filter((r) => !matchRow(r, params)); if (table === 'categories') { const ids = new Set(d.categories.map((c) => c.id)); d.expenses = d.expenses.filter((e) => ids.has(e.category_id)) } sessionStorage.setItem('pl:guest-data', JSON.stringify(d)); return { status: 204, body: null } }
    if (method === 'POST') { const add = (Array.isArray(body) ? body : [body]).map((r) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r })); d[table].unshift(...add); sessionStorage.setItem('pl:guest-data', JSON.stringify(d)); return { status: 201, body: add } }
    const hit = rows.filter((r) => matchRow(r, params))
    return { status: 200, body: method === 'HEAD' ? null : hit, count: `0-${hit.length}/${hit.length}` }
  }, { table, params, method, body, src: matchRow.toString() })
  return res
}

/** Guest: add long titles / huge amounts / extra categories to this tab's data, then reload. */
export async function stressGuest(page) {
  await page.evaluate(() => {
    const d = JSON.parse(sessionStorage.getItem('pl:guest-data'))
    const now = new Date(), m = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, day = `${m}-01`
    const extra = ['QA-TEST Transport & Fuel', 'QA-TEST Health', 'QA-TEST Education fees', 'QA-TEST Gifts'].map((name, i) => ({ id: crypto.randomUUID(), name, color: ['#e87ba4', '#008300', '#6250d6', '#e34948'][i], icon: 'wallet', sort_order: 10 + i, budget: i % 2 ? 1000 : null }))
    d.categories.push(...extra)
    d.categories.forEach((c, i) => d.expenses.unshift({ id: crypto.randomUUID(), category_id: c.id, month: m, spent_on: day, title: `QA-TEST ${c.name} — a very long expense description that should truncate nicely`, amount: 1234567.89 * (i + 1), created_at: now.toISOString() }))
    d.incomes.unshift({ id: crypto.randomUUID(), month: m, received_on: day, title: 'QA-TEST Salary', amount: 12345678.9, created_at: now.toISOString() })
    d.loans.unshift({ id: crypto.randomUUID(), month: m, due_on: day, title: 'QA-TEST Loan with a long name for wrapping', amount: 2500000, status: 'paid', created_at: now.toISOString() })
    sessionStorage.setItem('pl:guest-data', JSON.stringify(d))
  })
  await page.reload()
  await page.locator('.ink-card').first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(800)
}

/**
 * Wait until the page has stopped moving: no running animations and every element's position the same
 * across two checks in a row. Use this instead of fixed waits before measuring layout – fixed waits
 * pass on a fast laptop and fail on a slower CI machine.
 */
export async function settle(page, { timeout = 5000 } = {}) {
  await page
    .waitForFunction(
      () => {
        const busy = document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity)
        const snap = [...document.querySelectorAll('#root *')]
          .slice(0, 1500)
          .map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)},${getComputedStyle(e).opacity}` })
          .join('|')
        const same = snap === window.__settleSnap
        window.__settleSnap = snap
        return !busy && same
      },
      null,
      { polling: 150, timeout },
    )
    .catch(() => {}) // never hangs a test – the checks after it still run and report
}
