import { parseKeymap, serializeKeymap, rawFor } from './keymap.mjs'

/* ------------------------------------------------------------------ board
 * Physical key positions extracted from assets/keymap.svg (the staggered
 * Lily58 shape). The array order matches the ZMK `bindings` order 1:1.
 */
const RAW_POS = [
  // row 0 — ESC 1 2 3 4 5 | 6 7 8 9 0 `
  [30, 54], [78, 48], [126, 36], [174, 30], [222, 36], [270, 42],
  [534, 42], [582, 36], [630, 30], [678, 36], [726, 48], [774, 54],
  // row 1 — TAB Q W E R T | Y U I O P -
  [30, 102], [78, 96], [126, 84], [174, 78], [222, 84], [270, 90],
  [534, 90], [582, 84], [630, 78], [678, 84], [726, 96], [774, 102],
  // row 2 — CTRL A S D F G | H J K L ; '
  [30, 150], [78, 144], [126, 132], [174, 126], [222, 132], [270, 138],
  [534, 138], [582, 132], [630, 126], [678, 132], [726, 144], [774, 150],
  // row 3 — SHIFT Z X C V B DEL | BSPC N M , . / SHIFT
  [30, 198], [78, 192], [126, 180], [174, 174], [222, 180], [270, 186], [318, 162],
  [486, 162], [534, 186], [582, 180], [630, 174], [678, 180], [726, 192], [774, 198],
  // row 4 — ALT ENTER RAISE GUI | SPACE LOWER GUI ENTER
  [150, 228], [198, 229.2], [246, 234], [318, 234, 68], [486, 234, 68], [558, 234],
  [606, 229.2], [654, 229.2],
]
const POSITIONS = RAW_POS.map(([x, y, h]) => ({ x, y, w: 44, h: h ?? 44 }))

const SCALE = 1
const ORIGIN = 30
const PAD = 22

/* ------------------------------------------------------------------ legends */

const KEY_LABELS = {
  LSHFT: '⇧', RSHFT: '⇧', LCTRL: '⌃', RCTRL: '⌃', LALT: '⌥', RALT: '⌥',
  LGUI: '⌘', RGUI: '⌘', SPACE: '␣', ENTER: '⏎', BSPC: '⌫', DELETE: '⌦',
  TAB: '⇥', ESC: '⎋', LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓',
  SEMI: ';', SQT: "'", COMMA: ',', DOT: '.', FSLH: '/', BSLH: '\\',
  MINUS: '-', EQUAL: '=', GRAVE: '`', LBKT: '[', RBKT: ']',
  LBRC: '{', RBRC: '}', PIPE: '|', TILDE: '~', EXCL: '!', AT: '@',
  HASH: '#', DOLLAR: '$', PRCNT: '%', CARET: '^', AMPS: '&', STAR: '*',
  LPAR: '(', RPAR: ')', UNDER: '_', PLUS: '+', COLON: ':', DQT: '"',
  KP_PLUS: '＋', KP_MINUS: '−', KP_MULTIPLY: '×', KP_DIVIDE: '÷',
  C_VOL_UP: 'vol+', C_VOL_DN: 'vol−', C_MUTE: 'mute',
}

const SHIFT_MAP = {
  N1: '!', N2: '@', N3: '#', N4: '$', N5: '%',
  N6: '^', N7: '&', N8: '*', N9: '(', N0: ')',
  GRAVE: '~', MINUS: '_', EQUAL: '+', LBKT: '{', RBKT: '}',
  BSLH: '|', SEMI: ':', SQT: '"', COMMA: '<', DOT: '>', FSLH: '?',
}

const BEHAVIORS = [
  { v: '&kp', label: '&kp — key press', hint: 'Keycode, e.g. A, ESC, LSHFT, N1, C_VOL_UP' },
  { v: '&mo', label: '&mo — momentary layer', hint: 'Layer number, e.g. 1' },
  { v: '&lt', label: '&lt — layer-tap', hint: 'Layer then keycode, e.g. 1 SPACE' },
  { v: '&bt', label: '&bt — bluetooth', hint: 'BT_SEL 0 … BT_SEL 4, or BT_CLR' },
  { v: '&ext_power', label: '&ext_power — power', hint: 'EP_ON, EP_OFF or EP_TOG' },
  { v: '&trans', label: '&trans — transparent', hint: 'No params' },
  { v: '&none', label: '&none — no-op', hint: 'No params' },
  { v: '&reset', label: '&reset — reboot', hint: 'No params' },
  { v: '&bootloader', label: '&bootloader', hint: 'No params' },
  { v: '__custom__', label: 'custom…', hint: 'Full binding, e.g. &mt LSHFT A' },
]

const COMMON_KEYCODES = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  'N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'LSHFT', 'RSHFT', 'LCTRL', 'RCTRL', 'LALT', 'RALT', 'LGUI', 'RGUI',
  'ESC', 'TAB', 'ENTER', 'SPACE', 'BSPC', 'DELETE', 'INSERT', 'HOME', 'END',
  'PG_UP', 'PG_DN', 'LEFT', 'RIGHT', 'UP', 'DOWN', 'CAPS', 'PRINTSCREEN',
  'GRAVE', 'MINUS', 'EQUAL', 'LBKT', 'RBKT', 'BSLH', 'SEMI', 'SQT', 'COMMA',
  'DOT', 'FSLH', 'EXCL', 'AT', 'HASH', 'DOLLAR', 'PRCNT', 'CARET', 'AMPS',
  'STAR', 'LPAR', 'RPAR', 'UNDER', 'PLUS', 'PIPE', 'TILDE', 'COLON', 'DQT',
  'LBRC', 'RBRC', 'KP_PLUS', 'KP_MINUS', 'KP_MULTIPLY', 'KP_DIVIDE',
  'C_VOL_UP', 'C_VOL_DN', 'C_MUTE', 'C_PP', 'C_NEXT', 'C_PREV',
]

/* ------------------------------------------------------------------ state */

const state = {
  keymap: { text: '', layers: [] },
  conf: { text: '' },
  layout: { text: '' },
  dirty: false,
  view: 'keymap',
}

const els = {
  keymap: document.getElementById('keymap'),
  confRaw: document.getElementById('conf-raw'),
  layoutRaw: document.getElementById('layout-raw'),
  optDisplay: document.getElementById('opt-display'),
  optEncoder: document.getElementById('opt-encoder'),
  status: document.getElementById('status'),
  save: document.getElementById('save'),
  reload: document.getElementById('reload'),
  viewTitle: document.getElementById('view-title'),
  keycodes: document.getElementById('keycodes'),
  views: {
    keymap: document.getElementById('view-keymap'),
    conf: document.getElementById('view-conf'),
    layout: document.getElementById('view-layout'),
  },
  navItems: document.querySelectorAll('.nav-item'),
}

/* ------------------------------------------------------------------ helpers */

function prettyKey(k) {
  if (!k) return '?'
  const digit = /^N(\d)$/.exec(k)
  if (digit) return digit[1]
  return KEY_LABELS[k] || k
}

function layerName(n) {
  const layer = state.keymap.layers[n]
  if (layer) return layer.name.replace(/_layer$/, '').toUpperCase()
  return 'L' + n
}

function labelFor(b) {
  const { behavior, params } = b
  if (behavior === '&trans') return { main: '▽', shift: '' }
  if (behavior === '&none') return { main: '✕', shift: '' }
  if (behavior === '&kp') {
    const k = params[0] || ''
    return { main: prettyKey(k), shift: SHIFT_MAP[k] || '' }
  }
  if (behavior === '&mo') return { main: layerName(Number(params[0])), shift: '' }
  if (behavior === '&lt') {
    return { main: prettyKey(params[1] || '') + '\n' + layerName(Number(params[0])), shift: '' }
  }
  if (behavior === '&bt') {
    return params[0] === 'BT_CLR' ? { main: 'BT✕', shift: '' } : { main: 'BT' + (params[1] ?? ''), shift: '' }
  }
  if (behavior === '&ext_power') {
    return { main: { EP_ON: 'EP+', EP_OFF: 'EP−', EP_TOG: 'EP±' }[params[0]] || 'EP', shift: '' }
  }
  if (behavior === '&reset' || behavior === '&sys_reset') return { main: 'RST', shift: '' }
  if (behavior === '&bootloader') return { main: 'BOOT', shift: '' }
  return { main: rawFor(b), shift: '' }
}

function kind(b) {
  const { behavior, params } = b
  if (behavior === '&trans') return 'trans'
  if (behavior === '&none' || behavior === '&reset' || behavior === '&bootloader' || behavior === '&sys_reset') return 'sys'
  if (behavior === '&kp') {
    const k = params[0] || ''
    if (/^[LR](SHFT|CTRL|ALT|GUI)$/.test(k)) return 'mod'
    if (/^(UP|DOWN|LEFT|RIGHT|PG_UP|PG_DN|HOME|END)$/.test(k)) return 'nav'
    return 'key'
  }
  if (behavior === '&mo' || behavior === '&lt') return 'layer'
  if (behavior === '&bt') return 'bt'
  if (behavior === '&ext_power') return 'power'
  return 'key'
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}

/* ------------------------------------------------------------------ status */

let statusTimer
function setStatus(msg, kind = '') {
  els.status.textContent = msg
  els.status.className = 'status show' + (kind ? ' ' + kind : '')
  clearTimeout(statusTimer)
  statusTimer = setTimeout(() => els.status.classList.remove('show'), 2600)
}

function markDirty() {
  state.dirty = true
  els.save.disabled = false
}

function clearDirty() {
  state.dirty = false
  els.save.disabled = true
}

/* ------------------------------------------------------------------ load */

async function load() {
  setStatus('Loading…')
  const [km, cf, lay] = await Promise.all([
    fetch('/api/keymap').then(r => r.json()),
    fetch('/api/conf').then(r => r.json()),
    fetch('/api/layout').then(r => r.json()),
  ])
  state.keymap.text = km.text
  state.keymap.layers = parseKeymap(km.text)
  state.conf.text = cf.text
  state.layout.text = lay.text
  clearDirty()
  render()
  setStatus('Loaded ' + km.path, 'ok')
}

/* ------------------------------------------------------------------ render */

function render() {
  renderKeymap()
  renderConf()
  renderLayout()
  syncNav()
}

function syncNav() {
  els.navItems.forEach(b => b.classList.toggle('active', b.dataset.view === state.view))
  const titles = { keymap: 'Keymap', conf: 'Settings', layout: 'Layout' }
  els.viewTitle.textContent = titles[state.view] || 'Keymap'
  for (const [k, el] of Object.entries(els.views)) el.hidden = k !== state.view
}

function renderKeymap() {
  const container = els.keymap
  container.replaceChildren()
  state.keymap.layers.forEach((layer, li) => {
    const section = document.createElement('section')
    section.className = 'layer'

    const head = document.createElement('div')
    head.className = 'layer-head'
    const dot = document.createElement('span')
    dot.className = 'layer-dot'
    dot.style.background = ['#6cb2ff', '#f59e0b', '#a78bfa', '#4ade80', '#fb7185'][li % 5]
    const name = document.createElement('span')
    name.className = 'layer-name'
    name.textContent = layer.name
    const count = document.createElement('span')
    count.className = 'layer-count'
    count.textContent = `${layer.bindings.bindings.length} keys`
    head.append(dot, name, count)
    section.appendChild(head)
    section.appendChild(renderBoard(li))
    container.appendChild(section)
  })
}

function renderBoard(li) {
  const layer = state.keymap.layers[li]
  const board = document.createElement('div')
  board.className = 'board'

  let maxX = 0
  let maxY = 0
  for (const p of POSITIONS) {
    if (p.x + p.w > maxX) maxX = p.x + p.w
    if (p.y + p.h > maxY) maxY = p.y + p.h
  }
  board.style.width = (maxX - ORIGIN) * SCALE + PAD * 2 + 'px'
  board.style.height = (maxY - ORIGIN) * SCALE + PAD * 2 + 'px'

  POSITIONS.forEach((p, i) => {
    const b = layer.bindings.bindings[i]
    const key = document.createElement('button')
    key.type = 'button'
    key.className = 'key'
    key.style.left = (p.x - ORIGIN) * SCALE + PAD + 'px'
    key.style.top = (p.y - ORIGIN) * SCALE + PAD + 'px'
    key.style.width = p.w * SCALE + 'px'
    key.style.height = p.h * SCALE + 'px'

    if (!b) {
      key.classList.add('empty')
      key.disabled = true
      board.appendChild(key)
      return
    }

    key.classList.add(kind(b))
    const { main, shift } = labelFor(b)
    key.title = rawFor(b)
    if (main.length > 7) key.classList.add('small')
    if (shift) {
      const sh = document.createElement('span')
      sh.className = 'key-shift'
      sh.textContent = shift
      key.appendChild(sh)
    }
    const mn = document.createElement('span')
    mn.className = 'key-main'
    mn.textContent = main
    key.appendChild(mn)
    key.addEventListener('click', () => openEditor(li, i))
    board.appendChild(key)
  })
  return board
}

function renderConf() {
  const text = state.conf.text
  els.optDisplay.checked = /^\s*CONFIG_ZMK_DISPLAY=y\s*$/m.test(text)
  els.optEncoder.checked = /^\s*CONFIG_EC11=y\s*$/m.test(text)
  els.confRaw.value = text
}

function renderLayout() {
  els.layoutRaw.value = state.layout.text
}

/* ------------------------------------------------------------------ edit */

function openEditor(li, ki) {
  const layer = state.keymap.layers[li]
  const binding = layer.bindings.bindings[ki]
  const known = BEHAVIORS.some(x => x.v === binding.behavior)

  const overlay = document.createElement('div')
  overlay.className = 'overlay'
  overlay.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true">
      <h3>${escapeHtml(layer.name)} · key ${ki + 1}</h3>
      <label class="field">
        <span>Behavior</span>
        <select id="ed-behavior">${BEHAVIORS.map(x => `<option value="${x.v}">${escapeHtml(x.label)}</option>`).join('')}</select>
      </label>
      <label class="field" id="ed-params-wrap">
        <span>Params</span>
        <input id="ed-params" list="keycodes" autocomplete="off" spellcheck="false" />
      </label>
      <label class="field" id="ed-raw-wrap">
        <span>Binding</span>
        <input id="ed-raw" autocomplete="off" spellcheck="false" />
      </label>
      <p class="hint-text" id="ed-hint"></p>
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

  const NO_PARAM = new Set(['&trans', '&none', '&reset', '&bootloader'])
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
      next = { behavior: sel.value, params: paramsInput.value.trim().split(/\s+/).filter(Boolean) }
    }
    binding.behavior = next.behavior
    binding.params = next.params
    markDirty()
    close()
    renderKeymap()
    setStatus(`Edited ${layer.name} key ${ki + 1}`)
  })

  paramsInput.focus()
  paramsInput.select()
}

/* ------------------------------------------------------------------ settings */

function setConfOption(name, on) {
  let t = state.conf.text
  const onRe = new RegExp(`^\\s*${name}=y\\s*$`, 'm')
  const offRe = new RegExp(`^[#\\s]*${name}=y\\s*$`, 'm')
  if (on) {
    t = offRe.test(t) ? t.replace(offRe, `${name}=y`) : t.trimEnd() + `\n${name}=y\n`
  } else {
    t = t.replace(onRe, `# ${name}=y`)
  }
  state.conf.text = t
  markDirty()
  renderConf()
}

/* ------------------------------------------------------------------ save */

async function save() {
  const keymapText = serializeKeymap(state.keymap.text, state.keymap.layers)
  const payloads = [
    { name: 'keymap', text: keymapText },
    { name: 'conf', text: state.conf.text },
    { name: 'layout', text: state.layout.text },
  ]
  setStatus('Saving…')
  const results = await Promise.all(
    payloads.map(async p => {
      const r = await fetch('/api/' + p.name, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: p.text }),
      })
      const data = await r.json().catch(() => ({}))
      return { name: p.name, ok: r.ok, error: data.error }
    })
  )
  const failed = results.filter(r => !r.ok)
  if (failed.length) {
    setStatus('Save failed: ' + failed.map(f => f.name + ' (' + f.error + ')').join(', '), 'error')
    return
  }
  state.keymap.text = keymapText
  state.keymap.layers = parseKeymap(keymapText)
  clearDirty()
  setStatus('Saved ✓', 'ok')
}

/* ------------------------------------------------------------------ init */

for (const k of COMMON_KEYCODES) {
  const opt = document.createElement('option')
  opt.value = k
  els.keycodes.appendChild(opt)
}

document.getElementById('sidebar-foot').textContent =
  'Save writes to config/lily58.keymap, .conf and .json.'

els.navItems.forEach(btn => {
  btn.addEventListener('click', () => {
    state.view = btn.dataset.view
    render()
  })
})

els.save.addEventListener('click', save)
els.reload.addEventListener('click', () => {
  if (state.dirty && !confirm('Discard unsaved changes and reload from disk?')) return
  load()
})

els.confRaw.addEventListener('input', () => {
  state.conf.text = els.confRaw.value
  els.optDisplay.checked = /^\s*CONFIG_ZMK_DISPLAY=y\s*$/m.test(els.confRaw.value)
  els.optEncoder.checked = /^\s*CONFIG_EC11=y\s*$/m.test(els.confRaw.value)
  markDirty()
})

els.layoutRaw.addEventListener('input', () => {
  state.layout.text = els.layoutRaw.value
  markDirty()
})

els.optDisplay.addEventListener('change', () => setConfOption('CONFIG_ZMK_DISPLAY', els.optDisplay.checked))
els.optEncoder.addEventListener('change', () => {
  const on = els.optEncoder.checked
  setConfOption('CONFIG_EC11', on)
  setConfOption('CONFIG_EC11_TRIGGER_GLOBAL_THREAD', on)
})

window.addEventListener('beforeunload', e => {
  if (state.dirty) {
    e.preventDefault()
    e.returnValue = ''
  }
})

load().catch(err => setStatus('Load failed: ' + err.message, 'error'))
