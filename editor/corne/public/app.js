// app.js — Corne (QMK) keymap editor. The shell, board, layer blocks and
// firmware view are shared with the Lily58 editor (/shared/shell.mjs); this
// file only knows how to parse keymap.c and which keycodes mean what.

import { parseKeymap, serializeKeymap } from './parser.mjs'
import { view, LAYER_NAMES } from './keycodes.mjs'
import { pixelPositions } from './layout.mjs'
import { openKeyEditor } from './inspector.mjs'
import { openHelp } from '/shared/ui.mjs'
import { createShell, renderBoard, keyCap, layerBlock, highlightKey, enableDrag } from '/shared/shell.mjs'

const POSITIONS = pixelPositions()

// Which discovered config this editor is editing (?config=slug), resolved at
// boot from config/corne/*/ so new variants need no frontend change.
let CONFIG = new URLSearchParams(location.search).get('config')
let config = null
const API = () => `/api/keymap?config=${CONFIG}`
const AVAILABLE = new Set(['keymap', 'firmware'])

let parsed = null
let savedSnapshot = ''

const LEGEND = [
  ['sw-key', 'Key', 'A normal key press'],
  ['sw-mod', 'Modifier', 'Modifier keys (shift, ctrl, alt, gui)'],
  ['sw-nav', 'Navigation', 'Arrows, home/end, page up/down'],
  ['sw-layer', 'Layer', 'Momentary, toggle or layer-tap keys'],
  ['sw-light', 'Lighting', 'RGB matrix controls'],
  ['sw-trans', 'System', 'Transparent, no-op, bootloader'],
]

const shell = createShell({
  brand: 'Corne',
  legend: LEGEND,
  views: [{ id: 'keymap', icon: '⌨', label: 'Keymap' }],
  slug: () => CONFIG,
  onSave: () => save(),
  onReload: () => load(),
  onHelp: () => openHelp('offline Corne editor', [
    ['Edit a key', 'Click any keycap. The inspector opens on the right with every keycode and layer function.'],
    ['Layer keys', 'Pick <code>MO</code>, <code>TG</code>, <code>TO</code>, <code>TT</code>, <code>OSL</code> or <code>LT</code>, then the layer it acts on.'],
    ['Raw keycodes', 'The keycode field accepts any QMK expression, e.g. <code>LSFT(KC_A)</code>.'],
    ['Firmware', 'The <b>Firmware</b> view builds what you see and walks you through flashing it, one half at a time.'],
    ['Save & undo', '<kbd>Ctrl</kbd>+<kbd>S</kbd> saves. <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> undo and redo.'],
  ]),
  onNavigate: () => render(),
  snapshot: () => JSON.stringify(parsed.layers),
  restore: s => {
    parsed.layers = JSON.parse(s)
    render()
  },
})
const { els, setStatus } = shell

const layerNames = () => parsed.layers.map((l, i) => LAYER_NAMES[i] || l.name)

/* ------------------------------------------------------------------ render */

function render() {
  const container = els.keymap
  container.replaceChildren()
  parsed.layers.forEach((layer, li) => {
    container.appendChild(layerBlock({
      index: li,
      name: (LAYER_NAMES[li] || layer.name).toLowerCase(),
      count: layer.keys.length,
    }, renderBoard(POSITIONS, (p, i) => {
      const id = layer.keys[i]
      const { kind, main, shift } = view(id)
      return keyCap({ kind, main, shift, title: id, index: i, onClick: () => editKey(li, i) })
    })))
  })
  shell.setDirty(savedSnapshot !== serializeKeymap(parsed), config?.title || 'Corne')
  shell.syncNav(AVAILABLE)
}

let closeEditor = null
function editKey(li, ki) {
  closeEditor?.()
  highlightKey(els.keymap, { li, ki })
  closeEditor = openKeyEditor({
    title: layerNames()[li],
    subtitle: 'key ' + (ki + 1),
    current: parsed.layers[li].keys[ki],
    layerNames: layerNames(),
    panel: els.inspector,
    onApply: id => {
      shell.history.push()
      parsed.layers[li].keys[ki] = id
      render()
      highlightKey(els.keymap, { li, ki })
      setStatus(`Edited ${layerNames()[li]} key ${ki + 1}`, 'ok')
    },
    onClose: () => highlightKey(els.keymap, null),
  })
}

enableDrag(els.keymap, ({ from, to, copy }) => {
  const a = parsed.layers[from.li].keys
  const b = parsed.layers[to.li].keys
  shell.history.push()
  const moved = a[from.ki]
  if (!copy) a[from.ki] = b[to.ki]
  b[to.ki] = moved
  closeEditor?.()
  render()
  setStatus(`${copy ? 'Copied' : 'Swapped'} key ${from.ki + 1} ${copy ? 'to' : 'with'} key ${to.ki + 1}`, 'ok')
})

/* ------------------------------------------------------------------ load / save */

async function load() {
  const res = await fetch(API())
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || res.status)
  parsed = parseKeymap(data.text)
  savedSnapshot = serializeKeymap(parsed)
  shell.history.clear()
  render()
  setStatus('Loaded ' + (data.path || 'keymap.c'), 'ok')
}

async function save() {
  const text = serializeKeymap(parsed)
  setStatus('Saving…')
  const res = await fetch(API(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) return setStatus('Save failed: ' + (data.error || res.status), 'error')
  savedSnapshot = text
  shell.history.clear()
  render()
  setStatus('Saved ✓', 'ok')
  document.dispatchEvent(new CustomEvent('keys:saved'))
}

/* ------------------------------------------------------------------ boot */

async function boot() {
  const meta = await fetch('/api/configs').then(r => r.json())
  const mine = meta.configs.filter(c => c.board === 'corne')
  CONFIG = CONFIG || meta.defaults?.corne || mine[0]?.slug
  config = mine.find(c => c.slug === CONFIG)
  if (!config) throw new Error(`no Corne config "${CONFIG || ''}" in config/corne/`)
  CONFIG = config.slug
  document.title = config.title
  els.foot.textContent = 'Editing ' + config.dir
  await load()
}

boot().catch(err => setStatus('Load failed: ' + err.message, 'error'))
