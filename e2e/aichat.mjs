// Hisaab AI chat with the online brain (simulated Gemini): what's sent, fallbacks, switch, guests.
import { BASE, fakeSignIn, fakeSupabase, launch, newPage } from './lib.mjs'
let ok = 0, fail = 0
const check = (n, c, x = '') => { c ? ok++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`) }
const b = await launch()
const go = (p, u) => p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')) }, u)
const ask = async (p, q) => {
  const n = await p.locator('.ai-bubble').count()
  await p.getByLabel('Ask Hisaab AI').fill(q); await p.getByRole('button', { name: 'Send' }).click()
  await p.waitForFunction((n) => document.querySelectorAll('.ai-bubble').length > n, n, { timeout: 20000 }).catch(() => {})
  await p.waitForTimeout(2500) // typing animation
  return p.locator('.ai-bubble').last().innerText()
}

const p = await newPage(b, { width: 393, height: 852, mobile: true })
let reply = { json: { reply: 'GEMINI: You spent Rs 6,500 on Food this month.' } }
const { aiCalls } = await fakeSupabase(p.context(), { ai: () => reply })
await fakeSignIn(p)
await go(p, '/ai'); await p.waitForTimeout(1200)

let t = await ask(p, 'Where did my money go this month?')
check('online answer shown', /GEMINI: You spent Rs 6,500 on Food/.test(t), t.slice(0, 120))
const sent = aiCalls[0]?.body || {}
check('sends the question + a money summary', sent.action === 'chat' && sent.messages?.at(-1)?.text === 'Where did my money go this month?' && /Food: Rs 6,500/.test(sent.context) && /income Rs 120,000/.test(sent.context), (sent.context || '').slice(0, 200))
check('summary has recent transactions', /"Groceries" Rs 6,500/.test(sent.context || ''))
check('never sends the email, name or notes', !/tester@|secret note/.test(JSON.stringify(sent)))
check('signed request', /^Bearer /.test(aiCalls[0]?.auth || ''))

t = await ask(p, 'and how does that compare to my budget?')
check('follow-up includes the conversation so far', (aiCalls[1]?.body?.messages || []).length >= 3 && aiCalls[1].body.messages.some((m) => m.role === 'ai' && /GEMINI/.test(m.text)), JSON.stringify((aiCalls[1]?.body?.messages || []).map((m) => m.role + ':' + m.text.slice(0, 30))))

const before = aiCalls.length
t = await ask(p, 'Help me save Rs 50000 in 6 months')
check('commands with buttons stay on the phone (exact numbers)', aiCalls.length === before && (await p.locator('.msg-actions button').count()) > 0, `${aiCalls.length - before} calls`)

reply = { status: 429, json: { error: 'busy' } }
t = await ask(p, 'How can I save more?')
check('online AI busy → on-phone answer instead (no error)', t.length > 20 && !/GEMINI/.test(t) && !/error/i.test(t), t.slice(0, 80))

reply = { json: { reply: 'GEMINI late' }, delay: 40000 }
t = await ask(p, 'What is my balance?')
check('online AI too slow → on-phone answer after the timeout', !/GEMINI late/.test(t) && t.length > 10, t.slice(0, 80))
reply = { json: { reply: 'GEMINI: ok' } }

await go(p, '/profile/ai'); await p.waitForTimeout(800)
await p.getByRole('switch', { name: /Online AI/ }).click()
await go(p, '/ai'); await p.waitForTimeout(1000)
const n = aiCalls.length
t = await ask(p, 'Where did my money go this month?')
check('Online AI off → nothing sent, answered on the phone', aiCalls.length === n && !/GEMINI/.test(t))
await p.context().close()

// guests never use the online AI
const g = await newPage(b, { width: 393, height: 852, mobile: true })
await g.goto(BASE + '/'); await g.waitForTimeout(1200)
await g.getByRole('button', { name: /Try it as a guest/ }).click(); await g.locator('.ink-card').first().waitFor()
await go(g, '/ai'); await g.waitForTimeout(1000)
t = await ask(g, 'Where did my money go this month?')
check('guest: answered on the phone, no server call', t.length > 20 && !g.dbCalls.some((c) => /functions/.test(c)))
await go(g, '/profile/ai'); await g.waitForTimeout(800)
check('guest: no Online AI switch', (await g.getByText('Online AI').count()) === 0)
await g.context().close()
await b.close(); console.log(`\n${ok}/${ok + fail} passed`)
