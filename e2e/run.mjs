// Runs every end-to-end suite against the built app (dist/) and fails if any check fails.
//   npm run build && npm run test:e2e            all suites
//   npm run test:e2e -- offline dupes            only these
// Every suite runs as a guest or against a simulated database – never a real account.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from './server.mjs'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const PORT = 4173
const SUITES = [
  ['dupes', {}], // one tap / retry / offline sync = one transaction
  ['offline', {}], // offline outbox + auto sync
  ['categories', {}], // show / hide / reorder, income categories
  ['monthswipe', {}], // balance card month slide + rolling digits
  ['orb', {}], // Hisaab AI orb drawn and moving everywhere
  ['scan', {}], // receipt scanning: on the phone + Hisaab AI online (simulated)
  ['firstload', {}], // brand-new account: default categories, no load error
  ['aichat', {}], // Hisaab AI chat online (simulated Gemini): what's sent, fallbacks, switch
  ['account', {}],
  ['prefsync', {}],
  ['swipedel', {}],
  ['themes', {}],
  ['topfix', {}],
  ['androidsplash', {}],
  ['resp2', {}],
  ['redesign', {}],
  ['redesign', { ENGINE: 'webkit' }], // Safari engine
  ['devices', {}], // 18 phones / tablets / computers
  ['devices', { DARK: '1' }],
]
const only = process.argv.slice(2)
const list = only.length ? SUITES.filter(([n]) => only.includes(n)) : SUITES
fs.mkdirSync(path.join(DIR, 'shots/dev'), { recursive: true })

const server = await serve(PORT)
const results = []
for (const [name, env] of list) {
  const label = name + (Object.keys(env).length ? ` (${Object.entries(env).map(([k, v]) => `${k}=${v}`).join(' ')})` : '')
  const started = Date.now()
  const out = await new Promise((resolve) => {
    let text = ''
    const child = spawn(process.execPath, [`${name}.mjs`], { cwd: DIR, env: { ...process.env, BASE: `http://localhost:${PORT}`, ...env } })
    child.stdout.on('data', (d) => (text += d))
    child.stderr.on('data', (d) => (text += d))
    child.on('close', (code) => resolve({ text, code }))
  })
  const m = out.text.match(/(\d+)\/(\d+) passed/g)?.pop()?.match(/(\d+)\/(\d+)/)
  const passed = m && m[1] === m[2] && out.code === 0
  results.push({ label, passed })
  console.log(`${passed ? '✔' : '✘'} ${label}: ${m ? `${m[1]}/${m[2]}` : 'crashed'} (${Math.round((Date.now() - started) / 1000)}s)`)
  if (!passed) console.log(out.text.split('\n').filter((l) => /FAIL|Error|error/.test(l)).slice(0, 15).map((l) => '    ' + l).join('\n'))
}
server.close()
const failed = results.filter((r) => !r.passed)
console.log(failed.length ? `\n${failed.length} suite(s) failed: ${failed.map((r) => r.label).join(', ')}` : `\nAll ${results.length} suites passed`)
process.exit(failed.length ? 1 : 0)
