#!/usr/bin/env node
// Tiny local editor server for the Lily58 ZMK keymap. Zero dependencies.
//
//   node editor/server.mjs      → http://127.0.0.1:8787
//
// It serves ./public and exposes just enough API to read/write the repo's
// config/lily58.keymap and to read the physical layout from config/lily58.json.
// Binds to loopback only; there is no network access beyond your own machine.

import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')
const PUBLIC_DIR = path.join(__dirname, 'public')
const KEYMAP_PATH = path.join(REPO_ROOT, 'config', 'lily58.keymap')
const LAYOUT_PATH = path.join(REPO_ROOT, 'config', 'lily58.json')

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
  '.ico': 'image/x-icon',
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

function extractLayout(json) {
  const layouts = json.layouts || {}
  const first = layouts.default_transform || Object.values(layouts)[0]
  return {
    name: json.name || 'keyboard',
    layout: first?.layout || [],
    sensors: json.sensors || [],
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const p = url.pathname

    if (p === '/api/keymap' && req.method === 'GET') {
      const text = await readFile(KEYMAP_PATH, 'utf8')
      return send(res, 200, JSON.stringify({ path: 'config/lily58.keymap', text }))
    }

    if (p === '/api/keymap' && req.method === 'POST') {
      const raw = await readBody(req)
      let data
      try {
        data = JSON.parse(raw)
      } catch {
        return send(res, 400, JSON.stringify({ error: 'invalid JSON' }))
      }
      if (typeof data?.text !== 'string') {
        return send(res, 400, JSON.stringify({ error: 'missing text' }))
      }
      if (!data.text.includes('zmk,keymap')) {
        return send(res, 400, JSON.stringify({ error: 'refusing to write: not a zmk,keymap file' }))
      }
      await writeFile(KEYMAP_PATH, data.text, 'utf8')
      return send(res, 200, JSON.stringify({ ok: true, bytes: Buffer.byteLength(data.text) }))
    }

    if (p === '/api/layout' && req.method === 'GET') {
      const raw = await readFile(LAYOUT_PATH, 'utf8')
      return send(res, 200, JSON.stringify(extractLayout(JSON.parse(raw))))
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
  console.log(`Lily58 keymap editor → http://${HOST}:${PORT}`)
  console.log(`  editing ${path.relative(REPO_ROOT, KEYMAP_PATH)}`)
  console.log(`  layout  ${path.relative(REPO_ROOT, LAYOUT_PATH)}`)
})
