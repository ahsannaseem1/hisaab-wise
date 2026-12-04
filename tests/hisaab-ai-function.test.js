// The "hisaab-ai" Supabase Edge Function, run in Node with Gemini + Supabase auth simulated.
// Run: npm run test:unit
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'

process.env.SUPABASE_URL = 'https://proj.supabase.co'
process.env.SUPABASE_ANON_KEY = 'anon'
const { handler } = await import('../supabase/functions/hisaab-ai/index.ts')

let calls, gem
const realFetch = globalThis.fetch
beforeEach(() => {
  calls = []
  process.env.GEMINI_API_KEY = 'test-key'
  delete process.env.GEMINI_MODEL
  gem = { status: 200, text: 'You spent Rs 5,000 on Food.' }
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init })
    if (String(url).endsWith('/auth/v1/user')) {
      const auth = init.headers?.Authorization || ''
      return auth === 'Bearer good' ? new Response(JSON.stringify({ id: 'u1', role: 'authenticated' })) : new Response('{}', { status: 401 })
    }
    if (String(url).includes('generativelanguage.googleapis.com')) {
      const g = typeof gem === 'function' ? gem(String(url), JSON.parse(init.body)) : gem
      if (g.status !== 200) return new Response('{"error":{}}', { status: g.status })
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: g.text }] } }] }))
    }
    throw new Error('unexpected fetch ' + url)
  }
})
afterEach(() => (globalThis.fetch = realFetch))

const call = (body, token = 'good', method = 'POST') =>
  handler(new Request('https://proj.supabase.co/functions/v1/hisaab-ai', { method, headers: { Authorization: token ? `Bearer ${token}` : '', 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined }))
const geminiCalls = () => calls.filter((c) => c.url.includes('generativelanguage'))

describe('access', () => {
  it('rejects people who are not signed in', async () => {
    assert.equal((await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] }, null)).status, 401)
    assert.equal((await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] }, 'forged')).status, 401)
    assert.equal(geminiCalls().length, 0)
  })
  it('answers the browser pre-flight (CORS)', async () => {
    const r = await call(null, 'good', 'OPTIONS')
    assert.equal(r.status, 200)
    assert.match(r.headers.get('Access-Control-Allow-Headers'), /authorization/)
  })
  it('the key stays on the server: sent to Google in a header, never returned', async () => {
    const r = await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }], context: 'x' })
    const body = await r.text()
    assert.equal(geminiCalls()[0].init.headers['x-goog-api-key'], 'test-key')
    assert.ok(!geminiCalls()[0].url.includes('test-key'))
    assert.ok(!body.includes('test-key'))
  })
  it('says when the key has not been added yet', async () => {
    delete process.env.GEMINI_API_KEY
    const r = await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
    assert.equal(r.status, 503)
    assert.equal((await r.json()).error, 'not_configured')
  })
})

describe('chat', () => {
  it('sends the money summary + conversation, returns the reply', async () => {
    const r = await call({ action: 'chat', context: 'Food: Rs 5,000', messages: [{ role: 'user', text: 'Food?' }, { role: 'ai', text: 'Rs 5,000' }, { role: 'user', text: 'and last month?' }] })
    assert.equal(r.status, 200)
    assert.equal((await r.json()).reply, 'You spent Rs 5,000 on Food.')
    const sent = JSON.parse(geminiCalls()[0].init.body)
    assert.match(sent.systemInstruction.parts[0].text, /Food: Rs 5,000/)
    assert.deepEqual(sent.contents.map((c) => c.role), ['user', 'model', 'user'])
  })
  it('tells Gemini to answer in English unless the user writes in Urdu', async () => {
    await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
    assert.match(JSON.parse(geminiCalls()[0].init.body).systemInstruction.parts[0].text, /ENGLISH by default/)
  })
  it('strips markdown bold / headings from replies', async () => {
    gem = { status: 200, text: '## Tip\n**Save** more' }
    assert.equal((await (await call({ action: 'chat', messages: [{ role: 'user', text: 'tip' }] })).json()).reply, 'Tip\nSave more')
  })
  it('falls back to the next model if one does not exist / is overloaded / rejects the request', async () => {
    for (const bad of [404, 503, 400, 500]) {
      calls = []
      gem = (url) => (url.includes('gemini-flash-lite-latest') ? { status: bad } : { status: 200, text: 'ok' })
      const r = await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
      assert.equal((await r.json()).reply, 'ok', `after ${bad}`)
      assert.equal(geminiCalls().length, 2)
    }
  })
  it('tries the fast Lite model first', async () => {
    await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
    assert.match(geminiCalls()[0].url, /gemini-flash-lite-latest/)
  })
  it('a wrong key stops straight away and says so', async () => {
    gem = { status: 403 }
    const r = await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
    assert.equal((await r.json()).error, 'bad_key')
    assert.equal(geminiCalls().length, 1)
  })
  it('when every model fails, the reasons come back (never the key)', async () => {
    gem = { status: 500 }
    const body = await (await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })).json()
    assert.equal(body.error, 'ai_error')
    assert.ok(body.detail.length >= 3)
    assert.ok(!JSON.stringify(body).includes('test-key'))
  })
  it('uses GEMINI_MODEL first when set', async () => {
    process.env.GEMINI_MODEL = 'my-model'
    await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
    assert.match(geminiCalls()[0].url, /models\/my-model:generateContent/)
  })
  it('free quota used up everywhere → "busy" (the app then answers on the phone)', async () => {
    gem = { status: 429 }
    const r = await call({ action: 'chat', messages: [{ role: 'user', text: 'hi' }] })
    assert.equal(r.status, 429)
  })
  it('rejects an empty conversation', async () => {
    assert.equal((await call({ action: 'chat', messages: [] })).status, 400)
  })
})

describe('receipt', () => {
  const img = 'A'.repeat(500)
  it('returns cleaned-up receipt details', async () => {
    gem = { status: 200, text: JSON.stringify({ merchant: '  Imtiaz   Super Market ', total: '4520.00', date: '2026-12-03', payment_method: 'Debit card', category: 'Food', items: [{ name: 'Milk 1L', amount: 320 }], readable: true }) }
    const r = await call({ action: 'receipt', image: img, mime: 'image/jpeg' })
    const { receipt } = await r.json()
    assert.equal(receipt.merchant, 'Imtiaz Super Market')
    assert.equal(receipt.total, 4520)
    assert.equal(receipt.date, '2026-12-03')
    assert.equal(receipt.method, 'Debit card')
    assert.equal(receipt.category, 'Food')
    const sent = JSON.parse(geminiCalls()[0].init.body)
    assert.equal(sent.contents[0].parts[1].inline_data.data, img)
    assert.equal(sent.generationConfig.responseMimeType, 'application/json')
  })
  it('drops impossible values (future date, unknown category/method, negative total)', async () => {
    gem = { status: 200, text: JSON.stringify({ merchant: 'X', total: -5, date: '2999-01-01', payment_method: 'Bitcoin', category: 'Yachts' }) }
    const { receipt } = await (await call({ action: 'receipt', image: img })).json()
    assert.equal(receipt.total, null)
    assert.equal(receipt.date, null)
    assert.equal(receipt.method, null)
    assert.equal(receipt.category, null)
  })
  it('handles a reply wrapped in ```json fences', async () => {
    gem = { status: 200, text: '```json\n{"merchant":"KFC","total":1299}\n```' }
    const { receipt } = await (await call({ action: 'receipt', image: img })).json()
    assert.equal(receipt.total, 1299)
  })
  it('rejects things that are not an image', async () => {
    assert.equal((await call({ action: 'receipt', image: '<script>' })).status, 400)
    assert.equal(geminiCalls().length, 0)
  })
})
