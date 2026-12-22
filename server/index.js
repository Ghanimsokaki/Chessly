// @ts-check
/** Self-hosting entry point: serves the built site and online play from one process. */
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachSockets } from './sockets.js'

const root = fileURLToPath(new URL('../dist', import.meta.url))
/** @type {Record<string, string>} */
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
}

const server = createServer((req, res) => {
  let path = '/'
  try { path = decodeURIComponent((req.url ?? '/').split('?')[0]) } catch { /* bad escape: serve the app */ }
  let file = join(root, normalize('/' + path))
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    if (extname(path)) { res.writeHead(404).end('Not found'); return }
    file = join(root, 'index.html')
  }
  res.writeHead(200, {
    'content-type': types[extname(file)] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  })
  createReadStream(file).pipe(res)
})
attachSockets(server, '/api/ws')

const port = Number(process.env.PORT) || 3000
server.listen(port, () => console.log(`Chessly is running at http://localhost:${port}`))
