// The editor shell shared by the Lily58 and Corne editors: sidebar, header,
// views, inspector panel, status toast, dirty tracking, undo/redo, the
// Firmware view and the global shortcuts. A board's app.js supplies only what
// is genuinely board-specific (parsing, key labels, the key inspector).
//
//   const shell = createShell({ brand, views, legend, slug, ... })
//   shell.els.keymap        container for the layer blocks
//   shell.els.inspector     panel the board's key editor renders into
//   shell.setStatus(msg, kind)  /  shell.setDirty(bool, title)
//   shell.history           { push, undo, redo, clear }
//   shell.syncNav(available) show/hide views, mark the active one

import { h, initTooltips } from './ui.mjs'

/* ------------------------------------------------------------------ geometry */

const PAD = 22
const LAYER_COLOR_FALLBACKS = ['#6cb2ff', '#f59e0b', '#a78bfa', '#4ade80', '#fb7185']
// Read layer colours from the theme tokens so the design system stays the
// single source of truth; fall back to the defaults if unavailable.
export const LAYER_COLORS = LAYER_COLOR_FALLBACKS.map((fallback, i) => {
  try {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue(`--layer-${i}`).trim()
    return v || fallback
  } catch (e) {
    return fallback
  }
})

/* ------------------------------------------------------------------ board */

// Lay `positions` ({x, y, w, h} in px) out on a board. `cell(p, i)` returns the
// element for key i (see `keyCap`).
export function renderBoard(positions, cell) {
  const minX = Math.min(...positions.map(p => p.x))
  const minY = Math.min(...positions.map(p => p.y))
  const maxX = Math.max(...positions.map(p => p.x + p.w))
  const maxY = Math.max(...positions.map(p => p.y + p.h))
  const board = h('div', { class: 'board' })
  board.style.width = maxX - minX + PAD * 2 + 'px'
  board.style.height = maxY - minY + PAD * 2 + 'px'
  positions.forEach((p, i) => {
    const node = cell(p, i)
    Object.assign(node.style, {
      left: p.x - minX + PAD + 'px',
      top: p.y - minY + PAD + 'px',
      width: p.w + 'px',
      height: p.h + 'px',
    })
    board.appendChild(node)
  })
  return board
}

// One keycap button. Omit `kind` for an empty (disabled) slot.
export function keyCap({ kind, main, shift, title, index, onClick }) {
  if (!kind) return h('button', { type: 'button', class: 'key empty', disabled: true })
  const key = h('button', {
    type: 'button',
    class: 'key ' + kind + (main.length > 7 ? ' small' : ''),
    title,
    draggable: 'true',
  })
  key.dataset.ki = String(index)
  if (shift) key.appendChild(h('span', { class: 'key-shift', text: shift }))
  key.appendChild(h('span', { class: 'key-main', text: main }))
  key.addEventListener('click', onClick)
  return key
}

// A layer: coloured dot, name, key count, optional remove button, then content.
export function layerBlock({ index, name, count, onRemove, canRemove }, ...content) {
  const head = h('div', { class: 'layer-head' },
    h('span', { class: 'layer-dot', style: { background: LAYER_COLORS[index % LAYER_COLORS.length] } }),
    h('span', { class: 'layer-name', text: name }),
    h('span', { class: 'layer-count', text: `${count} keys` }))
  if (onRemove) {
    const btn = h('button', {
      type: 'button',
      class: 'layer-remove',
      text: '✕',
      title: 'Remove this layer',
      tip: 'Remove this layer and its bindings.',
      disabled: !canRemove,
    })
    btn.addEventListener('click', onRemove)
    head.appendChild(btn)
  }
  return h('section', { class: 'layer-block' }, head, ...content)
}

// Drag a key onto another to swap them (hold Alt/Option to copy instead).
// Works across layers. `onDrop({ from, to, copy })`, each end `{ li, ki }`.
export function enableDrag(container, onDrop) {
  let from = null
  const locate = el => {
    const key = el.closest?.('.key[draggable]')
    const block = key?.closest('.layer-block')
    if (!key || !block) return null
    return { key, li: [...container.children].indexOf(block), ki: Number(key.dataset.ki) }
  }
  const clear = () => container.querySelectorAll('.drop-target, .dragging').forEach(k => k.classList.remove('drop-target', 'dragging'))

  container.addEventListener('dragstart', e => {
    const at = locate(e.target)
    if (!at) return
    from = { li: at.li, ki: at.ki }
    at.key.classList.add('dragging')
    e.dataTransfer.effectAllowed = 'copyMove'
    e.dataTransfer.setData('text/plain', `${at.li}:${at.ki}`)
  })
  container.addEventListener('dragover', e => {
    const at = locate(e.target)
    if (!from || !at) return
    e.preventDefault()
    e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move'
    container.querySelectorAll('.drop-target').forEach(k => k !== at.key && k.classList.remove('drop-target'))
    at.key.classList.add('drop-target')
  })
  container.addEventListener('drop', e => {
    const at = locate(e.target)
    if (!from || !at) return
    e.preventDefault()
    const src = from
    clear()
    from = null
    if (src.li === at.li && src.ki === at.ki) return
    onDrop({ from: src, to: { li: at.li, ki: at.ki }, copy: e.altKey })
  })
  container.addEventListener('dragend', () => { from = null; clear() })
}

// Light up the key being edited in the inspector.
export function highlightKey(container, target) {
  document.querySelectorAll('.key.editing').forEach(k => k.classList.remove('editing'))
  if (!target) return
  container.children[target.li]?.querySelector(`.key[data-ki="${target.ki}"]`)?.classList.add('editing')
}

/* ------------------------------------------------------------------ shell */

/**
 * @param {object} o
 * @param {string} o.brand            sidebar title
 * @param {{id:string,icon:string,label:string,body?:string}[]} o.views
 *        Keymap first; `body` is extra HTML for views other than keymap/firmware.
 * @param {[string,string,string][]} o.legend   [swatchClass, label, tooltip]
 * @param {() => string} o.slug       current config slug (for the firmware panel)
 * @param {() => void} o.onSave
 * @param {() => void} o.onReload
 * @param {() => void} o.onHelp
 * @param {() => any} o.snapshot      capture undoable state
 * @param {(s:any) => void} o.restore apply a snapshot
 * @param {() => boolean} o.isDirty
 */
export function createShell(o) {
  const params = new URLSearchParams(location.search)
  const state = { view: params.get('view') || 'keymap' }

  document.body.insertAdjacentHTML('beforeend', `
    <div class="app">
      <aside class="sidebar">
        <div class="brand"><span class="brand-mark">⌨</span><span class="brand-name"></span></div>
        <nav></nav>
        <div class="sidebar-foot" id="sidebar-foot"></div>
      </aside>
      <div class="content">
        <header>
          <div class="head-left">
            <h1 id="view-title">Keymap</h1>
            <span id="dirty-dot" class="dirty-dot" hidden title="Unsaved changes"></span>
          </div>
          <div class="actions">
            <button id="help" class="icon-btn" type="button" data-tip="How to use this editor">?</button>
            <button id="reload" type="button" title="Discard changes and reload from disk">Reload</button>
            <button id="save" class="primary" type="button" disabled>Save</button>
          </div>
        </header>
        <main></main>
        <div id="status" class="status"></div>
      </div>
      <aside class="inspector" id="inspector" hidden></aside>
    </div>
    <datalist id="keycodes"></datalist>`)

  const $ = id => document.getElementById(id)
  const q = sel => document.querySelector(sel)
  q('.brand-name').textContent = o.brand

  const nav = q('nav')
  const main = q('main')
  const views = {}
  for (const v of [...o.views, { id: 'firmware', icon: '⇩', label: 'Firmware' }]) {
    nav.appendChild(h('button', { class: 'nav-item', type: 'button', dataset: { view: v.id } },
      h('span', { class: 'nav-icon', text: v.icon }), ' ' + v.label))
    const section = h('section', { id: 'view-' + v.id, class: 'view', hidden: true })
    if (v.id === 'keymap') {
      section.appendChild(h('div', { class: 'legend' }, ...o.legend.map(([cls, label, tip]) =>
        h('span', { class: 'legend-item', tip }, h('i', { class: 'sw ' + cls }), label))))
      section.appendChild(h('div', { id: 'keymap' }))
    } else if (v.body) {
      section.innerHTML = v.body
    }
    views[v.id] = section
    main.appendChild(section)
  }

  const els = {
    keymap: $('keymap'),
    status: $('status'),
    save: $('save'),
    reload: $('reload'),
    help: $('help'),
    viewTitle: $('view-title'),
    dirtyDot: $('dirty-dot'),
    keycodes: $('keycodes'),
    inspector: $('inspector'),
    foot: $('sidebar-foot'),
    views,
    navItems: nav.querySelectorAll('.nav-item'),
  }
  const titles = Object.fromEntries([...o.views, { id: 'firmware', label: 'Firmware' }].map(v => [v.id, v.title || v.label]))

  /* ---- status ---- */
  let statusTimer
  function setStatus(msg, kind = '') {
    els.status.textContent = msg
    els.status.className = 'status show' + (kind ? ' ' + kind : '')
    clearTimeout(statusTimer)
    statusTimer = setTimeout(() => els.status.classList.remove('show'), 2600)
  }

  /* ---- dirty ---- */
  let dirty = false
  function setDirty(value, title) {
    dirty = value
    els.save.disabled = !value
    els.dirtyDot.hidden = !value
    document.title = (value ? '● ' : '') + title
  }

  /* ---- history ---- */
  let past = []
  let future = []
  const history = {
    push() {
      past.push(o.snapshot())
      if (past.length > 100) past.shift()
      future = []
    },
    clear() { past = []; future = [] },
    undo() {
      if (!past.length) return
      future.push(o.snapshot())
      o.restore(past.pop())
      setStatus('Undo')
    },
    redo() {
      if (!future.length) return
      past.push(o.snapshot())
      o.restore(future.pop())
      setStatus('Redo')
    },
  }

  /* ---- nav / views ---- */
  function syncNav(available) {
    if (!available.has(state.view)) state.view = 'keymap'
    els.navItems.forEach(b => {
      const ok = available.has(b.dataset.view)
      b.hidden = !ok
      b.classList.toggle('active', ok && b.dataset.view === state.view)
    })
    els.viewTitle.textContent = titles[state.view] || 'Keymap'
    // Sections are not hidden when switching views — all available sections
    // stay visible (single-page), only the active nav item is highlighted.
    for (const [k, el] of Object.entries(views)) el.hidden = !available.has(k)
    if (state.view === 'firmware') showFirmware()
  }

  /* ---- firmware ---- */
  // The Build / Flash panel loads the first time its view opens, then keeps
  // itself current via `keys:saved` (a save can make firmware stale).
  let firmwarePanel = null
  function showFirmware() {
    if (!firmwarePanel) {
      firmwarePanel = import('/shared/firmware.mjs')
        .then(m => m.mountFirmware(views.firmware, { slug: o.slug() }))
        .catch(err => {
          firmwarePanel = null
          setStatus('Firmware panel failed: ' + err.message, 'error')
        })
    }
    return firmwarePanel
  }

  /* ---- wiring ---- */
  initTooltips()
  els.navItems.forEach(btn => btn.addEventListener('click', () => {
    state.view = btn.dataset.view
    o.onNavigate?.()
  }))
  els.save.addEventListener('click', o.onSave)
  els.reload.addEventListener('click', () => {
    if (dirty && !confirm('Discard unsaved changes and reload from disk?')) return
    o.onReload()
  })
  els.help.addEventListener('click', o.onHelp)

  document.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey
    if (!mod) return
    const key = e.key.toLowerCase()
    if (key === 's') {
      e.preventDefault()
      if (dirty) o.onSave()
      return
    }
    if (key !== 'z') return
    if (document.querySelector('.overlay')) return
    const tag = document.activeElement?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return
    e.preventDefault()
    if (e.shiftKey) history.redo()
    else history.undo()
  })

  window.addEventListener('beforeunload', e => {
    if (dirty) {
      e.preventDefault()
      e.returnValue = ''
    }
  })

  return { els, state, setStatus, setDirty, history, syncNav, showFirmware, isDirty: () => dirty }
}
