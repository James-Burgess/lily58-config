// Named keymap configs, discovered from the config/ tree.
//
// Layout convention — any number of variants per board:
//
//   config/<board>/
//     _template/            optional: shared defaults / scaffold for new variants
//       lily58.conf
//       lily58.json
//     v1/                   one variant directory per keymap
//       lily58.keymap       required (any *.keymap is accepted)
//       lily58.conf         optional — falls back to _template/ or the board dir
//       lily58.json         optional — falls back to _template/ or the board dir
//     v2/
//       lily58.keymap
//     ...
//
// Only directories are considered variants. Hidden (".foo") and underscore
// ("_template") directories are skipped, so add a variant by creating a folder:
// the editor picks it up on its next start, with no registry to edit.

import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const REPO_ROOT = path.resolve(__dirname, '..')
export const CONFIG_ROOT = path.join(REPO_ROOT, 'config')

function isDir(p) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

function isFile(p) {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

const rel = (abs) => path.relative(REPO_ROOT, abs).split(path.sep).join('/')

// Per-board rules: where variants live, which editor serves them, and which
// files make up one editable config.
export const BOARDS = {
  lily58: {
    label: 'Lily58',
    dir: 'lily58',
    editor: '/lily/',
    keymap: { preferred: 'lily58.keymap', fallbackExt: '.keymap' },
    extras: [
      { name: 'conf', preferred: 'lily58.conf' },
      { name: 'layout', preferred: 'lily58.json' },
    ],
  },
  corne: {
    label: 'Corne',
    dir: 'corne',
    editor: '/corne/',
    keymap: { preferred: 'keymap.c', fallbackExt: null },
    extras: [],
  },
}

function findKeymap(dir, rules) {
  if (isFile(path.join(dir, rules.preferred))) return rules.preferred
  if (!rules.fallbackExt) return null
  const match = readdirSync(dir)
    .filter((f) => f.endsWith(rules.fallbackExt) && !f.startsWith('.'))
    .sort()[0]
  return match || null
}

// A variant file wins; otherwise use the board template, then a board-level
// file (config/<board>/<name>).
function resolveExtra(boardDir, variantDir, preferred) {
  const candidates = [
    path.join(variantDir, preferred),
    path.join(boardDir, '_template', preferred),
    path.join(boardDir, preferred),
  ]
  return candidates.find(isFile) || null
}

function discoverBoard(id, board) {
  const boardDir = path.join(CONFIG_ROOT, board.dir)
  if (!isDir(boardDir)) return []

  const variants = readdirSync(boardDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  const configs = []
  for (const name of variants) {
    const variantDir = path.join(boardDir, name)
    const keymapName = findKeymap(variantDir, board.keymap)
    if (!keymapName) continue

    const files = { keymap: rel(path.join(variantDir, keymapName)) }
    for (const extra of board.extras) {
      const abs = resolveExtra(boardDir, variantDir, extra.preferred)
      if (abs) files[extra.name] = rel(abs)
    }

    configs.push({
      slug: `${id}-${name}`,
      board: id,
      boardLabel: board.label,
      name,
      title: `${name} — ${board.label}`,
      dir: rel(variantDir),
      files,
    })
  }
  return configs
}

export const CONFIGS = Object.entries(BOARDS).flatMap(([id, board]) => discoverBoard(id, board))

export function getConfig(slug) {
  return CONFIGS.find((c) => c.slug === slug)
}

// First discovered config for a board (used as the default when no ?config=).
export function defaultFor(board) {
  return CONFIGS.find((c) => c.board === board)
}

export function defaultForFile(file) {
  return CONFIGS.find((c) => c.files[file])
}

// Per-board write guards: reject a payload that doesn't look like the right
// format, so a bad save can't clobber the wrong kind of file.
export const KEYMAP_GUARDS = {
  lily58: (t) => t.includes('zmk,keymap'),
  corne: (t) => t.includes('keymaps[') && t.includes('MATRIX_ROWS'),
}

export const CONF_GUARD = (t) => /CONFIG_[A-Z0-9_]+/i.test(t)
export const LAYOUT_GUARD = (t) => t.trim().startsWith('{') && t.includes('layouts')
