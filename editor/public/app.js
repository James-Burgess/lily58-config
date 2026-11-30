import {
  parseKeymap,
  serializeKeymap,
  labelFor,
  rawFor,
  BEHAVIORS,
  COMMON_KEYCODES,
} from './keymap.mjs'

const UNIT = 56
const PAD = 3
const SIZE = UNIT - PAD * 2

const state = {
  text: '', // keymap text as last loaded/saved (edits live only in `layers`)
  layers: [],
  layout: [],
  active: 0,
  dirty: false,
  showAll: false,
}

const els = {
  tabs: document.getElementById('tabs'),
  board: document.getElementById('board'),
  status: document.getElementById('status'),
  save: document.getElementById('save'),
  reload: document.getElementById('reload'),
  download: document.getElementById('download'),
  showAll: document.getElementById('showAll'),
  keycodes: document.getElementById('keycodes'),
}

// ---------------------------------------------------------------- status

function setStatus(msg, kind = '') {
  els.status.textContent = msg
  els.status.className = 'status ' + kind
}

function markDirty() {
  state.dirty = true
  document.body.classList.add('dirty')
  els.save.disabled = false
}

// ---------------------------------------------------------------- load

async function load() {
  setStatus('Loading…')
  const [km, lay] = await Promise.all([
    fetch('/api/keymap').then(r => r.json()),
    fetch('/api/layout').then(r => r.json()),
  ])
  state.text = km.text
  state.layout = lay.layout || []
  state.layers = parseKeymap(state.text)
  state.dirty = false
  document.body.classList.remove('dirty')
  els.save.disabled = true
  if (state.active >= state.layers.length) state.active = 0
  setStatus(
    `${state.layers.length} layers · ${state.layout.length} keys · ${km.path}`,
    'ok'
  )
  render()
}

// ---------------------------------------------------------------- render

function render() {
  renderTabs()
  els.board.replaceChildren()
  if (state.showAll) {
    state.layers.forEach((layer, li) => {
      const h = document.createElement('h2')
      h.className = 'layer-title'
      h.textContent = layer.name
      els.board.appendChild(h)
      els.board.appendChild(renderBoard(li))
    })
  } else {
    els.board.appendChild(renderBoard(state.active))
  }
}

function renderTabs() {
  els.tabs.replaceChildren()
  state.layers.forEach((layer, i) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'tab' + (i === state.active && !state.showAll ? ' active' : '')
    btn.textContent = layer.name.replace(/_layer$/, '')
    btn.addEventListener('click', () => {
      state.active = i
      state.showAll = false
      els.showAll.checked = false
      render()
    })
    els.tabs.appendChild(btn)
  })
}

function renderBoard(layerIndex) {
  const layer = state.layers[layerIndex]
  const board = document.createElement('div')
  board.className = 'board'
  let maxX = 0
  let maxY = 0
  for (const p of state.layout) {
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  board.style.width = (maxX + 1) * UNIT + 'px'
  board.style.height = (maxY + 1) * UNIT + 'px'

  state.layout.forEach((p, i) => {
    const b = layer.bindings.bindings[i]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'key'
    btn.style.left = p.x * UNIT + PAD + 'px'
    btn.style.top = p.y * UNIT + PAD + 'px'
    btn.style.width = SIZE + 'px'
    btn.style.height = SIZE + 'px'
    if (!b) {
      btn.classList.add('empty')
      btn.textContent = '—'
      btn.disabled = true
    } else {
      btn.textContent = labelFor(b)
      btn.title = rawFor(b)
      btn.addEventListener('click', () => openEditor(layerIndex, i))
    }
    board.appendChild(btn)
  })
  return board
}

// ---------------------------------------------------------------- edit

function openEditor(layerIndex, keyIndex) {
  const layer = state.layers[layerIndex]
  const binding = layer.bindings.bindings[keyIndex]
  const known = BEHAVIORS.some(x => x.v === binding.behavior)

  const overlay = document.createElement('div')
  overlay.className = 'overlay'
  overlay.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true">
      <h3>${escapeHtml(layer.name)} · key ${keyIndex + 1}</h3>
      <label class="field">
        <span>Behavior</span>
        <select id="ed-behavior">
          ${BEHAVIORS.map(x => `<option value="${x.v}">${escapeHtml(x.label)}</option>`).join('')}
        </select>
      </label>
      <label class="field" id="ed-params-wrap">
        <span>Params</span>
        <input id="ed-params" list="keycodes" autocomplete="off" spellcheck="false" />
      </label>
      <label class="field" id="ed-raw-wrap">
        <span>Binding</span>
        <input id="ed-raw" autocomplete="off" spellcheck="false" />
      </label>
      <p class="hint" id="ed-hint"></p>
      <div class="row">
        <button id="ed-apply" class="primary" type="button">Apply</button>
        <button id="ed-cancel" type="button">Cancel</button>
      </div>
    </div>`
  document.body.appendChild(overlay)

  const sel = overlay.querySelector('#ed-behavior')
  const paramsWrap = overlay.querySelector('#ed-params-wrap')
  const paramsInput = overlay.querySelector('#ed-params')
  const rawWrap = overlay.querySelector('#ed-raw-wrap')
  const rawInput = overlay.querySelector('#ed-raw')
  const hint = overlay.querySelector('#ed-hint')

  function syncMode() {
    const custom = sel.value === '__custom__'
    paramsWrap.hidden = custom
    rawWrap.hidden = !custom
    const def = BEHAVIORS.find(x => x.v === sel.value)
    hint.textContent = def ? def.hint : ''
  }

  if (known) {
    sel.value = binding.behavior
    paramsInput.value = binding.params.join(' ')
  } else {
    sel.value = '__custom__'
    rawInput.value = rawFor(binding)
  }
  syncMode()
  const NO_PARAM = new Set(['&trans', '&none', '&reset', '&bootloader'])
  sel.addEventListener('change', () => {
    if (sel.value === '__custom__' && !rawInput.value) rawInput.value = rawFor(binding)
    if (NO_PARAM.has(sel.value)) paramsInput.value = ''
    syncMode()
  })

  function close() {
    overlay.remove()
    document.removeEventListener('keydown', onKey)
  }
  function onKey(e) {
    if (e.key === 'Escape') close()
  }
  document.addEventListener('keydown', onKey)
  overlay.addEventListener('click', e => {
    if (e.target === overlay) close()
  })
  overlay.querySelector('#ed-cancel').addEventListener('click', close)

  overlay.querySelector('#ed-apply').addEventListener('click', () => {
    let next
    if (sel.value === '__custom__') {
      const toks = rawInput.value.trim().split(/\s+/).filter(Boolean)
      if (!toks.length) return
      next = { behavior: toks[0], params: toks.slice(1) }
    } else {
      next = {
        behavior: sel.value,
        params: paramsInput.value.trim().split(/\s+/).filter(Boolean),
      }
    }
    binding.behavior = next.behavior
    binding.params = next.params
    markDirty()
    close()
    render()
    setStatus(`Edited ${layer.name} key ${keyIndex + 1} — ${rawFor(binding)}`, '')
  })

  paramsInput.focus()
  paramsInput.select()
}

// ---------------------------------------------------------------- save

async function save() {
  const text = serializeKeymap(state.text, state.layers)
  setStatus('Saving…')
  const res = await fetch('/api/keymap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    setStatus('Save failed: ' + (data.error || res.status), 'error')
    return
  }
  state.text = text
  state.layers = parseKeymap(text)
  state.dirty = false
  document.body.classList.remove('dirty')
  els.save.disabled = true
  setStatus('Saved to config/lily58.keymap ✓', 'ok')
  render()
}

function download() {
  const text = serializeKeymap(state.text, state.layers)
  const blob = new Blob([text], { type: 'text/plain' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'lily58.keymap'
  a.click()
  URL.revokeObjectURL(a.href)
}

async function reload() {
  if (state.dirty && !confirm('Discard unsaved changes and reload from disk?')) return
  await load()
}

// ---------------------------------------------------------------- init

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}

for (const k of COMMON_KEYCODES) {
  const opt = document.createElement('option')
  opt.value = k
  els.keycodes.appendChild(opt)
}

els.save.addEventListener('click', save)
els.download.addEventListener('click', download)
els.reload.addEventListener('click', reload)
els.showAll.addEventListener('change', () => {
  state.showAll = els.showAll.checked
  render()
})
window.addEventListener('beforeunload', e => {
  if (state.dirty) {
    e.preventDefault()
    e.returnValue = ''
  }
})

load().catch(err => setStatus('Load failed: ' + err.message, 'error'))
