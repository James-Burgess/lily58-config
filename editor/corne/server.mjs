#!/usr/bin/env node
// Corne keymap editor server. Zero dependencies.
//
//   node editor/corne/server.mjs   → http://127.0.0.1:8788
//
// Serves ./public and exposes read/write for the repo's Corne keymap:
//   config/corne/keymap.c
// Binds to loopback only.

import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..', '..')
const PUBLIC_DIR = path.join(__dirname, 'public')

const FILES = {
  keymap: 'config/corne/keymap.c',
}

// sanity guard so a bad payload can't clobber the wrong file
const GUARDS = {
  keymap: (t) => t.includes('keymaps[') && t.includes('MATRIX_ROWS'),
}

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT || 8788)

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const p = url.pathname

    const fileMatch = p.match(/^\/api\/(keymap)$/)
    if (fileMatch) {
      const name = fileMatch[1]
      const rel = FILES[name]
      const abs = path.join(REPO_ROOT, rel)

      if (req.method === 'GET') {
        const text = await readFile(abs, 'utf8')
        return send(res, 200, JSON.stringify({ path: rel, text }))
      }

      if (req.method === 'POST') {
        let data
        try {
          data = JSON.parse(await readBody(req))
        } catch {
          return send(res, 400, JSON.stringify({ error: 'invalid JSON' }))
        }
        if (typeof data?.text !== 'string') {
          return send(res, 400, JSON.stringify({ error: 'missing text' }))
        }
        if (!GUARDS[name](data.text)) {
          return send(res, 400, JSON.stringify({ error: `refusing to write ${rel}: content looks wrong` }))
        }
        await writeFile(abs, data.text, 'utf8')
        return send(res, 200, JSON.stringify({ ok: true, bytes: Buffer.byteLength(data.text) }))
      }
      return send(res, 405, JSON.stringify({ error: 'method not allowed' }))
    }

    // static files
    const rel = p === '/' ? '/index.html' : p
    const filePath = path.normalize(path.join(PUBLIC_DIR, rel))
    if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
      return send(res, 403, 'forbidden', 'text/plain')
    }
    try {
      const data = await readFile(filePath)
      const type = MIME[path.extname(filePath)] || 'application/octet-stream'
      return send(res, 200, data, type)
    } catch {
      return send(res, 404, 'not found', 'text/plain')
    }
  } catch (err) {
    console.error(err)
    return send(res, 500, JSON.stringify({ error: String(err) }))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Corne editor → http://${HOST}:${PORT}`)
  for (const [k, v] of Object.entries(FILES)) {
    console.log(`  ${k.padEnd(7)} ${v}`)
  }
})
