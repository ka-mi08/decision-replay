import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const base = fileURLToPath(new URL('../site', import.meta.url))
const mime = {
  '.html': 'text/html',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
}
const port = Number(process.env.PORT || 4173)
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const f = resolve(base, '.' + (path === '/' ? '/index.html' : path))
    if (!f.startsWith(base + sep) || !(extname(f) in mime) || !['GET', 'HEAD'].includes(req.method))
      throw Error()
    const body = await readFile(f)
    res.writeHead(200, {
      'Content-Type': mime[extname(f)] + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    })
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
