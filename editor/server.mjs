#!/usr/bin/env node
// Unified local editor server — one entry point for both boards.
//
//   node editor/server.mjs   → http://127.0.0.1:8787
//
// Routes:
//   /                     landing page (list of named configs)
//   /lily/…               Lily58 (ZMK) editor   — editor/public/
//   /corne/…              Corne  (QMK) editor   — editor/corne/public/
//   /api/configs          list of named configs
//   /api/<file>?config=…  read/write one config's file (keymap/conf/layout)
//
// Binds to loopback only; no network access beyond your own machine.

import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

import {
  BOARDS,
  CONFIG_ROOT,
  CONFIGS,
  REPO_ROOT,
  defaultFor,
  defaultForFile,
  getConfig,
  KEYMAP_GUARDS,
  CONF_GUARD,
  LAYOUT_GUARD,
} from './configs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const PUBLIC_DIRS = {
  lily: path.join(__dirname, 'public'),
  corne: path.join(__dirname, 'corne', 'public'),
}
const LANDING = path.join(__dirname, 'landing.html')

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

// Resolve a config + file name to the absolute repo path (or an error).
function resolveFile(slug, file) {
  const cfg = getConfig(slug)
  if (!cfg) return { error: 'unknown config: ' + slug }
  const rel = cfg.files[file]
  if (!rel) return { error: `config "${cfg.title}" has no "${file}" file` }
  const abs = path.resolve(REPO_ROOT, rel)
  // Discovery only produces paths under config/, but never trust a writable
  // path that escaped it.
  if (abs !== CONFIG_ROOT && !abs.startsWith(CONFIG_ROOT + path.sep)) {
    return { error: 'refusing path outside config/: ' + rel }
  }
  return { abs, rel, board: cfg.board }
}

function guardFor(cfg, file, text) {
  if (file === 'keymap') return KEYMAP_GUARDS[cfg.board](text)
  if (file === 'conf') return CONF_GUARD(text)
  if (file === 'layout') return LAYOUT_GUARD(text)
  return false
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const p = url.pathname

    // ---- landing page ----
    if (p === '/' || p === '/index.html') {
      const html = await readFile(LANDING)
      return send(res, 200, html, 'text/html; charset=utf-8')
    }

    // ---- config list ----
    if (p === '/api/configs') {
      const list = CONFIGS.map((c) => ({
        slug: c.slug,
        board: c.board,
        boardLabel: c.boardLabel,
        name: c.name,
        title: c.title,
        dir: c.dir,
        files: c.files,
      }))
      const defaults = Object.fromEntries(
        Object.keys(BOARDS).map((id) => [id, defaultFor(id)?.slug ?? null]),
      )
      return send(res, 200, JSON.stringify({ configs: list, defaults }))
    }

    // ---- config file read/write ----
    const fileMatch = p.match(/^\/api\/(keymap|conf|layout)$/)
    if (fileMatch) {
      const file = fileMatch[1]
      const slug = url.searchParams.get('config') || defaultForFile(file)?.slug
      const cfg = getConfig(slug)
      if (!cfg) return send(res, 404, JSON.stringify({ error: 'unknown config: ' + slug }))
      const r = resolveFile(slug, file)
      if (r.error) return send(res, 404, JSON.stringify({ error: r.error }))

      if (req.method === 'GET') {
        const text = await readFile(r.abs, 'utf8')
        return send(res, 200, JSON.stringify({ path: r.rel, text }))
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
        if (!guardFor(cfg, file, data.text)) {
          return send(res, 400, JSON.stringify({ error: `refusing to write ${r.rel}: content looks wrong` }))
        }
        await writeFile(r.abs, data.text, 'utf8')
        return send(res, 200, JSON.stringify({ ok: true, bytes: Buffer.byteLength(data.text) }))
      }
      return send(res, 405, JSON.stringify({ error: 'method not allowed' }))
    }

    // ---- /lily/ and /corne/ without ?config= → first discovered variant ----
    const boardRoot = p.match(/^\/(lily|corne)\/?$/)
    if (boardRoot && !url.searchParams.get('config')) {
      const board = boardRoot[1] === 'lily' ? 'lily58' : 'corne'
      const first = defaultFor(board)
      if (first) {
        res.writeHead(302, { Location: `/${boardRoot[1]}/?config=${first.slug}` })
        return res.end()
      }
    }

    // ---- static files: /lily/… and /corne/… ----
    const mount = p.match(/^\/(lily|corne)\/(.*)$/)
    if (mount) {
      const [, board, rest] = mount
      const filePath = path.normalize(path.join(PUBLIC_DIRS[board], rest || 'index.html'))
      const base = PUBLIC_DIRS[board]
      if (filePath !== base && !filePath.startsWith(base + path.sep)) {
        return send(res, 403, 'forbidden', 'text/plain')
      }
      try {
        const data = await readFile(filePath)
        return send(res, 200, data, MIME[path.extname(filePath)] || 'application/octet-stream')
      } catch {
        return send(res, 404, 'not found', 'text/plain')
      }
    }

    return send(res, 404, 'not found', 'text/plain')
  } catch (err) {
    console.error(err)
    return send(res, 500, JSON.stringify({ error: String(err) }))
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Unified editor → http://${HOST}:${PORT}`)
  for (const c of CONFIGS) {
    const editor = `${BOARDS[c.board].editor}?config=${c.slug}`
    console.log(`  ${c.title.padEnd(22)} ${editor}`)
  }
  if (!CONFIGS.length) {
    console.log('  no configs found — add config/<board>/<variant>/ with a keymap file')
  }
})
