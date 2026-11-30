#!/usr/bin/env node
// Tiny local editor server for the Lily58 ZMK config. Zero dependencies.
//
//   node editor/server.mjs      → http://127.0.0.1:8787
//
// Serves ./public and exposes read/write for the repo's config files:
//   config/lily58.keymap, config/lily58.conf, config/lily58.json
// Binds to loopback only; there is no network access beyond your own machine.

import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const PUBLIC_DIR = path.join(__dirname, 'public')

// files exposed by the API (route → repo-relative path)
const FILES = {
  keymap: 'config/lily58.keymap',
  conf: 'config/lily58.conf',
  layout: 'config/lily58.json',
}

// sanity guard so a bad payload can't clobber the wrong file
const GUARDS = {
  keymap: t => t.includes('zmk,keymap'),
  conf: t => /CONFIG_[A-Z0-9_]+/i.test(t),
  layout: t => t.trim().startsWith('{') && t.includes('layouts'),
}

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number(process.env.PORT || 8787)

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

    const fileMatch = p.match(/^\/api\/(keymap|conf|layout)$/)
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
  console.log(`Lily58 editor → http://${HOST}:${PORT}`)
  for (const [k, v] of Object.entries(FILES)) {
    console.log(`  ${k.padEnd(7)} ${v}`)
  }
})
