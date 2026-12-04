// Hisaab AI – online brain (Supabase Edge Function "hisaab-ai").
// Holds the Google Gemini API key on the server, so it is never inside the app.
//
//   POST { action: 'chat', messages: [{ role: 'user' | 'ai', text }], context: '…money summary…' } → { reply }
//   POST { action: 'receipt', image: '<base64 jpeg>', mime: 'image/jpeg' } → { receipt: { merchant, total, date, … } }
//
// Only signed-in users can call it (guests never do – their data stays on the phone).
// Secrets (Supabase → Edge Functions → Secrets):  GEMINI_API_KEY (required), GEMINI_MODEL (optional)
// Written as plain JavaScript inside a .ts file, so it can also be tested with Node.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const env = (k) => (typeof Deno !== 'undefined' ? Deno.env.get(k) : globalThis.process?.env?.[k])
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// Fast "Lite" models first (quick, generous free tier), then full Flash. GEMINI_MODEL (if set) goes first.
// Each try gets a few seconds; a slow, overloaded or unknown model just moves on to the next one.
const MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash']
const BUDGET_MS = 26000 // whole request (the app waits ~30 s, then answers on the phone)
const TRY_MS = 14000 // one model
const CATEGORIES = ['Food', 'Shopping', 'Transport', 'Bills', 'Health', 'Education', 'Fun']
const METHODS = ['Cash', 'Debit card', 'Credit card', 'Bank transfer', 'JazzCash', 'Easypaisa']

// a few requests per minute per person (per server instance) – protects the free quota
const hits = new Map()
function limited(uid) {
  const now = Date.now()
  const recent = (hits.get(uid) || []).filter((t) => now - t < 60000)
  recent.push(now)
  hits.set(uid, recent)
  return recent.length > 20
}

async function userOf(req) {
  const auth = req.headers.get('Authorization') || ''
  if (!/^Bearer\s+\S+/.test(auth)) return null
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: auth, apikey: env('SUPABASE_ANON_KEY') || '' } })
  if (!res.ok) return null
  const u = await res.json()
  return u?.id && u.role === 'authenticated' ? u : null
}

async function gemini(body) {
  const key = env('GEMINI_API_KEY')
  if (!key) throw Object.assign(new Error('not_configured'), { status: 503 })
  const models = [...new Set([env('GEMINI_MODEL'), ...MODELS].filter(Boolean))]
  const started = Date.now()
  const tried = []
  for (const model of models) {
    const left = BUDGET_MS - (Date.now() - started)
    if (left < 3000) break
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), Math.min(TRY_MS, left))
    let res
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
    } catch {
      tried.push(`${model}: timeout`)
      continue // too slow → next model
    } finally {
      clearTimeout(timer)
    }
    if (!res.ok) {
      let why = ''
      try {
        why = (await res.json())?.error?.message || ''
      } catch {
        /* no body */
      }
      tried.push(`${model}: ${res.status} ${why.slice(0, 120)}`)
      if (res.status === 401 || res.status === 403) throw Object.assign(new Error('bad_key'), { status: 502, detail: tried })
      continue // 404 unknown model, 400 not supported, 429 this model's quota, 5xx overloaded → next model
    }
    const data = await res.json()
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
    if (text) return text
    tried.push(`${model}: empty (${data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || 'no text'})`)
  }
  const busy = tried.length && tried.every((t) => / 429 |timeout| 503 /.test(t))
  throw Object.assign(new Error(busy ? 'busy' : 'ai_error'), { status: busy ? 429 : 502, detail: tried })
}

const SYSTEM = `You are Hisaab AI, the friendly money companion inside the Hisaab Wise expense tracker (used mostly in Pakistan).
Answer questions about the user's own money using ONLY the data summary provided. Rules:
- Be short and warm: 2-6 sentences or a few bullet points ("• "). No markdown headings, no tables, no bold.
- Use the user's currency exactly as in the summary (e.g. "Rs 12,500"). Never invent numbers; if the data doesn't show it, say so.
- Give practical, specific suggestions based on their categories, budgets and goals.
- You are not a licensed financial adviser: for investments/loans/tax give general guidance only.
- If asked something unrelated to money or the app, answer briefly and steer back to their finances.
- Language: reply in ENGLISH by default. Only if the user's latest message is itself written in Roman Urdu or Urdu, reply in that same language.`

async function chat(body) {
  const msgs = Array.isArray(body.messages) ? body.messages.slice(-12) : []
  const context = String(body.context || '').slice(0, 14000)
  const contents = msgs
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text.slice(0, 2000) }] }))
  if (!contents.length || contents[contents.length - 1].role !== 'user') throw Object.assign(new Error('bad_request'), { status: 400 })
  const reply = await gemini({
    systemInstruction: { parts: [{ text: `${SYSTEM}\n\nTHE USER'S MONEY (summary):\n${context}` }] },
    contents,
    generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
  })
  return { reply: reply.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').slice(0, 3000) }
}

const RECEIPT_PROMPT = `Read this photo of a receipt, bill or card slip and return ONLY JSON:
{"merchant": string|null, "total": number|null, "date": "YYYY-MM-DD"|null, "currency": string|null,
 "payment_method": ${JSON.stringify(METHODS)} one of these or null, "category": ${JSON.stringify(CATEGORIES)} one of these or null,
 "items": [{"name": string, "amount": number}] (at most 15), "readable": boolean}
- total = the final amount paid (grand total / net payable), not a subtotal. Numbers without commas or currency.
- Dates in Pakistan are usually day first (03/12/2026 = 3 December 2026).
- merchant = the shop / company name, nicely capitalised.
- category: groceries, supermarkets (Imtiaz, Carrefour, Metro, Al-Fatah, Naheed …), restaurants, cafés, food delivery → "Food";
  fuel, ride-hailing, parking → "Transport"; electricity / gas / internet / phone / rent → "Bills"; pharmacy, doctor → "Health";
  clothes, shoes, electronics, gifts, department stores → "Shopping"; school, books, courses → "Education"; cinema, games, trips → "Fun".
- payment_method: "Credit card" only if the slip says credit; a VISA / Mastercard / card number without "credit" → "Debit card";
  JazzCash / Easypaisa when shown; "Cash" when it says cash / change; otherwise null.
- If the photo isn't a receipt or can't be read, set "readable": false and the rest to null.`

const clean = (v, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : null)

async function receipt(body) {
  const image = String(body.image || '')
  if (!/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 200)) || image.length < 100) throw Object.assign(new Error('bad_request'), { status: 400 })
  if (image.length > 6_000_000) throw Object.assign(new Error('too_big'), { status: 413 })
  const mime = /^image\/(jpeg|png|webp|heic|heif)$/.test(body.mime) ? body.mime : 'image/jpeg'
  const text = await gemini({
    contents: [{ role: 'user', parts: [{ text: RECEIPT_PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 1200 },
  })
  let r
  try {
    r = JSON.parse(text.replace(/^```(json)?|```$/g, ''))
  } catch {
    throw Object.assign(new Error('unreadable'), { status: 502 })
  }
  const total = Number(r.total)
  const today = new Date().toISOString().slice(0, 10)
  const date = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date <= today && r.date >= '2000-01-01' ? r.date : null
  return {
    receipt: {
      readable: r.readable !== false,
      merchant: clean(r.merchant, 40),
      total: Number.isFinite(total) && total > 0 && total < 1e9 ? Math.round(total * 100) / 100 : null,
      date,
      currency: clean(r.currency, 8),
      method: METHODS.includes(r.payment_method) ? r.payment_method : null,
      category: CATEGORIES.includes(r.category) ? r.category : null,
      items: Array.isArray(r.items) ? r.items.slice(0, 15).map((i) => ({ name: clean(i?.name, 60), amount: Number(i?.amount) || null })).filter((i) => i.name) : [],
    },
  }
}

export async function handler(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  try {
    const user = await userOf(req)
    if (!user) return json({ error: 'sign_in_required' }, 401)
    if (limited(user.id)) return json({ error: 'busy' }, 429)
    const body = await req.json().catch(() => ({}))
    if (body.action === 'chat') return json(await chat(body))
    if (body.action === 'receipt') return json(await receipt(body))
    if (body.action === 'ping') return json({ ok: true, configured: !!env('GEMINI_API_KEY') })
    return json({ error: 'unknown_action' }, 400)
  } catch (e) {
    return json({ error: e.message || 'error', ...(e.detail ? { detail: e.detail } : {}) }, e.status || 500)
  }
}

if (typeof Deno !== 'undefined') Deno.serve(handler)
