#!/usr/bin/env node
// Standalone Corne keymap editor server. Zero dependencies.
//
//   node editor/corne/server.mjs   → http://127.0.0.1:8788
//
// Prefer the unified server (`node editor/server.mjs`) — this standalone
// entry point exists for working on the Corne editor in isolation. Both use the
// same discovery logic, so every config/corne/<variant>/keymap.c is editable.
//
// Binds to loopback only.

import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

import { CONFIGS, REPO_ROOT, defaultFor, getConfig, KEYMAP_GUARDS } from '../configs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.join(__dirname, 'public')
const CORNE_CONFIGS = CONFIGS.filter((c) => c.board === 'corne')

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

    if (p === '/api/configs') {
      const list = CORNE_CONFIGS.map((c) => ({ slug: c.slug, board: c.board, name: c.name, title: c.title }))
      return send(res, 200, JSON.stringify({ configs: list, defaults: { corne: defaultFor('corne')?.slug ?? null } }))
    }

    if (p === '/api/keymap') {
      const slug = url.searchParams.get('config') || defaultFor('corne')?.slug
      const cfg = getConfig(slug)
      if (!cfg || cfg.board !== 'corne') {
        return send(res, 404, JSON.stringify({ error: 'unknown Corne config: ' + slug }))
      }
      const rel = cfg.files.keymap
      const abs = path.resolve(REPO_ROOT, rel)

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
        if (!KEYMAP_GUARDS.corne(data.text)) {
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
  for (const c of CORNE_CONFIGS) {
    console.log(`  ${c.title.padEnd(20)} ${c.files.keymap}`)
  }
})
