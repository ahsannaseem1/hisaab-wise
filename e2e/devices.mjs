// Device matrix: layout gaps/overlaps, safe areas, sideways scroll, dock clearance, toasts, splash.
import { chromium, webkit } from 'playwright'
import { settle } from './lib.mjs'
const BASE = process.env.BASE || 'http://localhost:4173'
const ONLY = process.env.ONLY
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; if (!c || process.env.V) console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
// name, engine, w, h, dpr, touch, safe-area top (status bar), safe-area bottom
const DEVICES = [
  ['iPhone SE', 'webkit', 375, 667, 2, true, 20, 0],
  ['iPhone 13 mini', 'webkit', 375, 812, 3, true, 50, 34],
  ['iPhone 15', 'webkit', 393, 852, 3, true, 59, 34],
  ['iPhone 16 Pro', 'webkit', 402, 874, 3, true, 62, 34],
  ['iPhone 16 Pro Max', 'webkit', 440, 956, 3, true, 62, 34],
  ['Galaxy S8 (small Android)', 'chromium', 360, 740, 3, true, 0, 0],
  ['Pixel 7', 'chromium', 412, 915, 2.6, true, 0, 0],
  ['Galaxy S24 Ultra', 'chromium', 384, 824, 3.75, true, 0, 0],
  ['Galaxy Z Fold (folded)', 'chromium', 344, 882, 3, true, 0, 0],
  ['iPad mini', 'webkit', 744, 1133, 2, true, 24, 20],
  ['iPad Air (landscape)', 'webkit', 1180, 820, 2, true, 24, 20],
  ['iPad Pro 12.9', 'webkit', 1024, 1366, 2, true, 24, 20],
  ['Galaxy Tab S9', 'chromium', 800, 1280, 2, true, 0, 0],
  ['Laptop 1280', 'chromium', 1280, 800, 1, false, 0, 0],
  ['Laptop 1366', 'chromium', 1366, 768, 1, false, 0, 0],
  ['MacBook Air', 'webkit', 1440, 900, 2, false, 0, 0],
  ['Desktop 1920', 'chromium', 1920, 1080, 1, false, 0, 0],
  ['Desktop 2560', 'chromium', 2560, 1440, 1, false, 0, 0],
]
const PAGES = ['/', '/transactions', '/insights', '/budgets', '/goals', '/notifications', '/profile', '/profile/payments', '/loans', '/add', '/ai']
const engines = { chromium: await chromium.launch(), webkit: await webkit.launch() }
for (const [name, eng, w, h, dpr, touch, sat, sab] of DEVICES) {
  if (ONLY && !name.includes(ONLY)) continue
  const ctx = await engines[eng].newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: eng === 'chromium' && touch && w < 900, serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: process.env.DARK ? 'dark' : 'light' })
  await ctx.addInitScript(([sat, sab]) => {
    try { localStorage.setItem('pl:onboarded', 'true') } catch {}
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = `:root{--sat:${sat}px !important;--sab:${sab}px !important}`; document.head.append(s) })
  }, [sat, sab])
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  // splash covers the full screen
  await p.goto(BASE + '/'); await p.waitForTimeout(300)
  const sp = await p.evaluate(() => { const e = document.querySelector('.splash-screen'); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight } })
  check(`${name}: splash covers the whole screen`, !sp || (sp.top <= 0 && sp.bottom >= sp.h - 1), JSON.stringify(sp))
  await p.waitForTimeout(1600)
  // sign-in fits, no scroll
  const login = await p.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }))
  check(`${name}: sign-in fits the screen`, login.sh <= login.ih + 1 && login.sw <= login.iw + 1, JSON.stringify(login))
  check(`${name}: sign-in content below the status bar`, (await p.locator('.login-top').boundingBox()).y >= sat)
  await p.getByRole('button', { name: /Try it as a guest/ }).click(); await p.locator('.ink-card').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(700)
  const issues = []
  for (const path of PAGES) {
    await p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, path); await p.waitForTimeout(150); await settle(p)
    const r = await p.evaluate(({ sat }) => {
      const out = []
      const vis = (e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.height > 2 && r.width > 2 }
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push('sideways scroll')
      // stacked siblings must not overlap and should have a gap
      const containers = document.querySelectorAll('.spend-body, .ink-tiles, .ink-head, .ink-tile, .tx-row, .topbar, .hello-row, .card-head, .goal-head, .goal-foot, .budget-top, .info-row, .profile-head, .screen-in, .home-grid, .home-main, .txp-aside, .txp-main, .ins-grid, .profile-cols, .profile-left, .profile-right, .goals-head, .add-form, .cat-list, .budget-list, .goal-list, .notif-group')
      for (const c of containers) {
        if (!vis(c)) continue
        const kids = [...c.children].filter((k) => vis(k) && getComputedStyle(k).position !== 'absolute' && getComputedStyle(k).position !== 'fixed' && !k.classList.contains('banners') && !k.classList.contains('sticky-save'))
        for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
          const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect()
          const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left)
          const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
          if (xOverlap > 4 && yOverlap > 1) out.push(`overlap in .${c.className.split(' ')[0]}: ${kids[i].className.split(' ')[0] || kids[i].tagName} × ${kids[j].className.split(' ')[0] || kids[j].tagName} (${Math.round(yOverlap)}px)`)
          else if (xOverlap > 4 && j === i + 1) { const gap = b.top - a.bottom; const cardLevel = /\b(screen-in|home-grid|home-main|txp-aside|txp-main|ins-grid|profile-cols|profile-left|profile-right|goals-head|add-form|budget-list|goal-list|notif-group)\b/.test(c.className); if (cardLevel && gap >= 0 && gap < 6) out.push(`tight gap ${Math.round(gap)}px in .${c.className.split(' ')[0]}: ${kids[i].className.split(' ')[0]} → ${kids[j].className.split(' ')[0]}`) }
        }
      }
      // text cut off: money / titles running past their box
      for (const m of document.querySelectorAll('.ink-tile .money, .tx-amount, .money-xl, .money-lg, .delta-pill, .topbar-title')) {
        if (!vis(m)) continue
        const box = m.closest('.ink-tile, .tx-row, .ink-main, .card, .topbar') || m.parentElement
        const r = m.getBoundingClientRect(), b = box.getBoundingClientRect()
        if (r.right > b.right + 1 || m.scrollWidth > m.clientWidth + 1) out.push(`cut off: ${m.className.split(' ')[0]} "${m.textContent.slice(0, 18)}"`)
      }
      // header below the status bar (at the top of the page)
      const head = document.querySelector('.screen-in > .banners > *, .screen-in > .topbar, .ai-top .round-btn, .scan-top')
      if (head && head.getBoundingClientRect().top < sat - 1) out.push(`header under status bar (${Math.round(head.getBoundingClientRect().top)} < ${sat})`)
      return out
    }, { sat })
    // bottom: last content must clear the floating tab bar
    const clear = await p.evaluate(() => {
      const dock = document.querySelector('.dock-wrap'); if (!dock || getComputedStyle(dock).display === 'none') return true
      scrollTo(0, document.documentElement.scrollHeight)
      const last = [...document.querySelectorAll('.screen-in > *')].filter((e) => e.getBoundingClientRect().height > 2).pop()
      return !last || last.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top + 2
    })
    await p.waitForTimeout(200)
    if (!clear) r.push('last item hidden under the tab bar')
    if (path === '/add') {
      const saveOk = await p.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); const s = document.querySelector('.sticky-save'); const rows = [...document.querySelectorAll('.add-form > :not(.sticky-save)')].filter((e) => e.getBoundingClientRect().height > 2).pop(); return !s || !rows || rows.getBoundingClientRect().bottom <= s.getBoundingClientRect().top + 14 })
      if (!saveOk) r.push('last field hidden behind the Save button at the end')
    }
    for (const x of r) issues.push(`${path} ${x}`)
  }
  check(`${name}: every screen – no overlaps/tight gaps, safe areas, no sideways scroll, clears tab bar`, !issues.length, issues.slice(0, 6).join(' | '))
  // toast below the status bar
  await p.evaluate(() => { history.pushState({}, '', '/goals'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(600)
  await p.getByRole('button', { name: 'Create New Goal' }).click(); await p.locator('#goal-name').fill('Test'); await p.locator('#goal-target').fill('1000'); await p.getByRole('button', { name: 'Create goal' }).click(); await p.waitForTimeout(700)
  const t = await p.locator('[data-sonner-toast]').first().boundingBox().catch(() => null)
  check(`${name}: toasts appear below the status bar`, !t || t.y >= sat, t ? `${Math.round(t.y)}` : 'no toast')
  await p.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')) }); await p.waitForTimeout(600)
  await p.screenshot({ path: `shots/dev/${name.replace(/[^\w]+/g, '_')}.png` })
  check(`${name}: no errors`, !errors.length, errors.slice(0, 2).join(' | '))
  await ctx.close()
}
for (const e of Object.values(engines)) await e.close()
console.log(`\n${ok}/${ok + fail} passed`)
