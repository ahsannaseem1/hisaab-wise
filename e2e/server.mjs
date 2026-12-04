// Minimal stand-in for Netlify: serves dist/, applies dist/_headers (security headers, CSP) and the
// SPA rule from dist/_redirects – so tests run against exactly what gets deployed.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const PORT = Number(process.env.PORT || 4173)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }

const rules = []
let cur = null
for (const line of fs.readFileSync(path.join(DIST, '_headers'), 'utf8').split('\n')) {
  if (!line.trim() || line.trim().startsWith('#')) continue
  if (!/^\s/.test(line)) rules.push((cur = { pattern: line.trim(), headers: {} }))
  else {
    const i = line.indexOf(':')
    cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
}
const match = (p, url) => (p.endsWith('*') ? url.startsWith(p.slice(0, -1)) : url === p)
const spa = /^\/\*\s+\/index\.html\s+200/m.test(fs.readFileSync(path.join(DIST, '_redirects'), 'utf8'))

export function serve(port = PORT) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0])
    let file = path.join(DIST, url)
    if (!file.startsWith(DIST)) return res.writeHead(403).end()
    if (url.endsWith('/')) file = path.join(file, 'index.html')
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (!spa) return res.writeHead(404).end('Not found')
      file = path.join(DIST, 'index.html')
    }
    for (const r of rules) if (match(r.pattern, url)) for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v.replace(' upgrade-insecure-requests', '')) // local is http
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream')
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(port, () => resolve(server)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) serve().then(() => console.log(`serving dist on http://localhost:${PORT}`))
