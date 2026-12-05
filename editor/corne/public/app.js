// app.js — Corne keymap editor UI. Vanilla JS, no dependencies.
import { parseKeymap, serializeKeymap } from './parser.mjs'
import { info, CANDIDATES, LAYER_NAMES, LAYER_FUNCS } from './keycodes.mjs'
import { positions } from './layout.mjs'

const U = 54 // px per layout unit
const POS = positions()

// Which discovered config this editor is editing (?config=slug), resolved at
// boot from config/corne/*/ so new variants need no frontend change.
let CONFIG = new URLSearchParams(location.search).get('config')
const API = () => `/api/keymap?config=${CONFIG}`

const $ = (sel) => document.querySelector(sel)

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue
    if (k === 'class') node.className = v
    else if (k === 'text') node.textContent = v
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v)
    else node.setAttribute(k, v)
  }
  for (const c of children.flat()) {
    if (c == null) continue
    node.append(typeof c === 'string' ? document.createTextNode(c) : c)
  }
  return node
}

// ---------- state ----------
let parsed = null
let activeLayer = 0
let history = []
let historyIndex = -1
let savedSnapshot = ''

// ---------- history ----------
function pushHistory() {
  history = history.slice(0, historyIndex + 1)
  history.push(JSON.stringify(parsed.layers))
  historyIndex = history.length - 1
  if (history.length > 100) history.shift()
}

function applyHistory() {
  parsed.layers = JSON.parse(history[historyIndex])
  render()
}

// ---------- rendering ----------
function keyInfo(id) {
  return info(id)
}

function renderKey(layerIdx, keyIdx, key, pos) {
  const i = keyInfo(key)
  const btn = el('button', {
    class: `key k-${i.kind}`,
    style: `left:${(pos.x * U).toFixed(1)}px;top:${(pos.y * U).toFixed(1)}px;`,
    title: key,
    onclick: () => openDialog(layerIdx, keyIdx),
  })
  btn.append(el('span', { class: 'cap', text: i.label }))
  if (i.sub) btn.append(el('span', { class: 'sub', text: i.sub }))
  return btn
}

function render() {
  const tabs = $('#tabs')
  tabs.replaceChildren(
    ...parsed.layers.map((l, i) =>
      el('button', { class: `tab${i === activeLayer ? ' active' : ''}`, onclick: () => setLayer(i) },
        el('span', { class: 'tab-name', text: LAYER_NAMES[i] || l.name }),
      ),
    ),
  )

  const board = $('#board')
  board.replaceChildren()
  const layer = parsed.layers[activeLayer]
  const wrap = el('div', { class: 'board', style: `width:${boardWidth()}px;height:${boardHeight()}px` })
  layer.keys.forEach((key, i) => wrap.append(renderKey(activeLayer, i, key, POS[i])))
  board.append(wrap)

  const dirty = savedSnapshot !== serializeKeymap(parsed)
  const saveBtn = $('#save')
  saveBtn.classList.toggle('dirty', dirty)
  saveBtn.textContent = dirty ? 'Save *' : 'Save'
  $('#status').textContent = dirty ? 'unsaved changes' : ''
}

function boardWidth() {
  return Math.ceil(Math.max(...POS.map((p) => p.x)) * U) + U + 8
}
function boardHeight() {
  return Math.ceil(Math.max(...POS.map((p) => p.y)) * U) + U + 8
}

function setLayer(i) {
  activeLayer = i
  render()
}

// ---------- key dialog ----------
let dialogCtx = null // { layerIdx, keyIdx }

function openDialog(layerIdx, keyIdx) {
  dialogCtx = { layerIdx, keyIdx }
  const current = parsed.layers[layerIdx].keys[keyIdx]
  renderDialog(current)
  $('#modal').classList.remove('hidden')
}

function closeDialog() {
  $('#modal').classList.add('hidden')
  dialogCtx = null
}

function setKey(id) {
  if (!dialogCtx) return
  const { layerIdx, keyIdx } = dialogCtx
  parsed.layers[layerIdx].keys[keyIdx] = id
  pushHistory()
  render()
  closeDialog()
}

function renderDialog(current) {
  const card = $('#modal-card')
  card.replaceChildren()

  card.append(
    el('div', { class: 'dlg-head' },
      el('strong', { text: `Edit key` }),
      el('span', { class: 'muted', text: current }),
      el('button', { class: 'x', text: '✕', onclick: closeDialog }),
    ),
  )

  const search = el('input', { class: 'search', placeholder: 'Search keycodes…', oninput: (e) => filterCandidates(e.target.value) })
  card.append(search)

  // layer functions
  const layerSel = el('select', { class: 'layer-sel' },
    ...LAYER_NAMES.map((n, i) => el('option', { value: i, text: n })),
  )
  const layerRow = el('div', { class: 'layer-row' },
    el('span', { class: 'muted', text: 'Layer:' }), layerSel,
  )
  const layerBtns = el('div', { class: 'layer-btns' },
    ...LAYER_FUNCS.map((f) =>
      el('button', {
        class: 'lf',
        title: f.hint,
        onclick: () => {
          const n = layerSel.value
          const name = LAYER_NAMES[n] || n
          if (f.id === 'LT') setKey(`LT(${n}, KC_TRNS)`)
          else setKey(`${f.id}(_${name})`)
        },
      }, el('span', { class: 'lf-name', text: f.id }), el('span', { class: 'lf-desc', text: f.label })),
    ),
  )
  card.append(el('div', { class: 'section', text: 'Layer functions' }), layerRow, layerBtns)

  // candidate grid
  card.append(el('div', { class: 'section', text: 'Keycodes' }))
  const grid = el('div', { class: 'grid', id: 'candidate-grid' })
  card.append(grid)
  renderCandidates(grid, '')

  // raw input
  card.append(el('div', { class: 'section', text: 'Raw keycode' }))
  const raw = el('input', { class: 'raw', value: current, onkeydown: (e) => { if (e.key === 'Enter') setKey(raw.value.trim()) } })
  card.append(el('div', { class: 'raw-row' }, raw,
    el('button', { class: 'apply', onclick: () => setKey(raw.value.trim()) }, 'Apply'),
  ))
}

function renderCandidates(grid, query) {
  grid.replaceChildren()
  const q = query.trim().toLowerCase()
  const groups = new Map()
  for (const c of CANDIDATES) {
    const i = info(c.id)
    const hay = `${c.id} ${i.label} ${i.sub || ''} ${c.group}`.toLowerCase()
    if (q && !hay.includes(q)) continue
    if (!groups.has(c.group)) groups.set(c.group, [])
    groups.get(c.group).push(c)
  }
  if (groups.size === 0) {
    grid.append(el('div', { class: 'muted', text: 'no matches' }))
    return
  }
  for (const [group, items] of groups) {
    grid.append(el('div', { class: 'group-label', text: group }))
    const row = el('div', { class: 'group' })
    for (const c of items) {
      const i = info(c.id)
      row.append(el('button', { class: 'cand', title: c.id, onclick: () => setKey(c.id) },
        el('span', { class: 'cap', text: i.label }),
        i.sub ? el('span', { class: 'sub', text: i.sub }) : null,
      ))
    }
    grid.append(row)
  }
}

function filterCandidates(q) {
  renderCandidates($('#candidate-grid'), q)
}

// ---------- save / load ----------
async function load() {
  const res = await fetch(API())
  const data = await res.json()
  parsed = parseKeymap(data.text)
  savedSnapshot = serializeKeymap(parsed)
  activeLayer = 0
  render()
}

async function save() {
  const text = serializeKeymap(parsed)
  const res = await fetch(API(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const data = await res.json()
  if (res.ok) {
    savedSnapshot = text
    render()
    $('#status').textContent = 'saved ✓'
    document.dispatchEvent(new CustomEvent('keys:saved'))
    setTimeout(() => { if (serializeKeymap(parsed) === savedSnapshot) $('#status').textContent = '' }, 1500)
  } else {
    $('#status').textContent = 'save failed: ' + (data.error || '?')
  }
}

// ---------- firmware ----------
// The Build / Flash panel is shared with the Lily58 editor. It loads the first
// time the button is pressed and refreshes after every save (`keys:saved`).
let firmwarePanel = null

function openFirmware() {
  $('#firmware-modal').classList.remove('hidden')
  if (!firmwarePanel) {
    firmwarePanel = import('/shared/firmware.mjs')
      .then(m => m.mountFirmware($('#firmware-mount'), { slug: CONFIG }))
      .catch(err => {
        firmwarePanel = null
        $('#status').textContent = 'firmware panel failed: ' + err.message
      })
  }
}

// ---------- boot ----------
window.addEventListener('DOMContentLoaded', () => {
  $('#save').onclick = save
  $('#undo').onclick = () => { if (historyIndex > 0) { historyIndex--; applyHistory() } }
  $('#redo').onclick = () => { if (historyIndex < history.length - 1) { historyIndex++; applyHistory() } }
  $('#modal').onclick = (e) => { if (e.target === $('#modal')) closeDialog() }
  $('#firmware-btn').onclick = openFirmware
  $('#firmware-close').onclick = () => $('#firmware-modal').classList.add('hidden')
  $('#firmware-modal').onclick = (e) => { if (e.target === $('#firmware-modal')) $('#firmware-modal').classList.add('hidden') }

  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key === 's') { e.preventDefault(); save() }
    if (mod && e.key === 'z') { e.preventDefault(); if (e.shiftKey) $('#redo').click(); else $('#undo').click() }
    if (e.key === 'Escape') closeDialog()
  })

  boot().catch((err) => {
    $('#status').textContent = 'load failed: ' + err.message
  })
})

async function boot() {
  if (!CONFIG) {
    const meta = await fetch('/api/configs').then((r) => r.json())
    CONFIG = meta.defaults?.corne || meta.configs.find((c) => c.board === 'corne')?.slug
  }
  if (!CONFIG) throw new Error('no Corne configs in config/corne/')
  await load()
  if (new URLSearchParams(location.search).get('view') === 'firmware') openFirmware()
}
