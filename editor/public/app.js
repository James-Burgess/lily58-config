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
  {
    v: '&kp', name: 'Key press', icon: '⌨', desc: 'A character, number, symbol or modifier', params: 'keycode',
    tip: 'Types the key normally. e.g. A, N1, ESC, LSHFT, C_VOL_UP. The shifted symbol appears above the key on the board.',
  },
  {
    v: '&mo', name: 'Momentary layer', icon: '⇪', desc: 'Hold to switch layer, release to return', params: 'layer',
    tip: 'While held, the chosen layer becomes active. The layer name shows on the key (e.g. LOWER).',
  },
  {
    v: '&lt', name: 'Layer-tap', icon: '⇪⌨', desc: 'Tap types a key, hold switches layer', params: 'layerKey',
    tip: 'A quick tap types the key; holding switches to the layer. e.g. tap = space, hold = LOWER.',
  },
  {
    v: '&bt', name: 'Bluetooth', icon: '⛁', desc: 'Switch or clear a Bluetooth profile', params: 'bt',
    tip: 'BT_SEL 0–4 selects a paired device slot (up to five). BT_CLR clears the current slot.',
  },
  {
    v: '&ext_power', name: 'External power', icon: '⏻', desc: 'Toggle external power (LiPo cutoff)', params: 'power',
    tip: 'Controls an external power MOSFET. EP_ON = on, EP_OFF = off, EP_TOG = toggle.',
  },
  {
    v: '&trans', name: 'Transparent', icon: '▽', desc: 'Fall through to the layer below', params: null,
    tip: 'This key does nothing here; the key on the layer beneath shows through.',
  },
  {
    v: '&none', name: 'No-op', icon: '✕', desc: 'Do nothing when pressed', params: null,
    tip: 'A dead key — ignores presses entirely.',
  },
  {
    v: '&reset', name: 'Reset', icon: '↻', desc: 'Reboot the keyboard', params: null,
    tip: 'Restarts the firmware without entering the bootloader.',
  },
  {
    v: '&bootloader', name: 'Bootloader', icon: '⚡', desc: 'Enter the bootloader', params: null,
    tip: 'Reboots into the UF2 bootloader so you can flash new firmware.',
  },
  {
    v: '__custom__', name: 'Custom', icon: '✎', desc: 'Any raw ZMK binding', params: 'raw',
    tip: 'Type a full binding, e.g. &mt LSHFT A (mod-tap) or a macro / behavior name.',
  },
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

const KEYCODE_GROUPS = [
  { name: 'Letters', codes: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') },
  { name: 'Numbers', codes: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N0'] },
  { name: 'Modifiers', codes: ['LSHFT', 'LCTRL', 'LALT', 'LGUI', 'RSHFT', 'RCTRL', 'RALT', 'RGUI'] },
  { name: 'Editing', codes: ['ESC', 'TAB', 'ENTER', 'SPACE', 'BSPC', 'DELETE', 'INSERT', 'HOME', 'END', 'PG_UP', 'PG_DN'] },
  { name: 'Arrows', codes: ['LEFT', 'RIGHT', 'UP', 'DOWN'] },
  {
    name: 'Symbols',
    codes: ['GRAVE', 'MINUS', 'EQUAL', 'LBKT', 'RBKT', 'BSLH', 'SEMI', 'SQT', 'COMMA', 'DOT', 'FSLH',
      'EXCL', 'AT', 'HASH', 'DOLLAR', 'PRCNT', 'CARET', 'AMPS', 'STAR', 'LPAR', 'RPAR', 'UNDER',
      'PLUS', 'PIPE', 'TILDE', 'COLON', 'DQT', 'LBRC', 'RBRC'],
  },
  { name: 'Media', codes: ['C_VOL_UP', 'C_VOL_DN', 'C_MUTE', 'C_PP', 'C_NEXT', 'C_PREV'] },
]

const CONF_TOGGLES = [
  { name: 'CONFIG_ZMK_DISPLAY', label: 'OLED display', tip: 'Enable the 128×32 OLED status screen on each half.' },
  {
    name: 'CONFIG_EC11', label: 'Encoder', tip: 'Enable the rotary encoder (volume knob).',
    also: ['CONFIG_EC11_TRIGGER_GLOBAL_THREAD'],
  },
  { name: 'CONFIG_ZMK_SLEEP', label: 'Deep sleep', tip: 'Allow the keyboard to enter deep sleep after it has been idle.' },
  { name: 'CONFIG_ZMK_POINTING', label: 'Mouse / pointing', tip: 'Enable mouse movement and scroll behaviors.' },
  { name: 'CONFIG_ZMK_HID_INDICATORS', label: 'HID indicators', tip: 'Mirror host LED state (caps lock, etc.) back to the keyboard.' },
  { name: 'CONFIG_BT_CTLR_TX_PWR_PLUS_8', label: 'Max Bluetooth TX power', tip: 'Transmit at +8 dBm for better range, at the cost of battery life.' },
]

const CONF_NUMBERS = [
  {
    name: 'CONFIG_ZMK_IDLE_TIMEOUT', label: 'Idle timeout (ms)', placeholder: '30000',
    tip: 'How long without key presses before the keyboard goes idle. Default 30000.',
  },
  {
    name: 'CONFIG_ZMK_IDLE_SLEEP_TIMEOUT', label: 'Sleep timeout (ms)', placeholder: '900000',
    tip: 'How long before deep sleep (needs deep sleep enabled). Default 900000.',
  },
]

/* ------------------------------------------------------------------ state */

const state = {
  keymap: { text: '', layers: [] },
  conf: { text: '', saved: '' },
  layout: { text: '', saved: '' },
  dirty: false,
  view: 'keymap',
}

const els = {
  keymap: document.getElementById('keymap'),
  confRaw: document.getElementById('conf-raw'),
  layoutRaw: document.getElementById('layout-raw'),
  settingsList: document.getElementById('settings-list'),
  status: document.getElementById('status'),
  save: document.getElementById('save'),
  reload: document.getElementById('reload'),
  help: document.getElementById('help'),
  viewTitle: document.getElementById('view-title'),
  dirtyDot: document.getElementById('dirty-dot'),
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

function shortLayer(n) {
  return layerName(n).replace(/_layer$/, '')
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

/* ------------------------------------------------------------------ tooltips
 * One floating tooltip for anything with a `data-tip` attribute.
 */
const tipEl = document.createElement('div')
tipEl.className = 'tip'
document.body.appendChild(tipEl)

function hideTip() {
  tipEl.classList.remove('show')
}
function positionTip(x, y) {
  const pad = 8
  const r = tipEl.getBoundingClientRect()
  let px = x + 14
  let py = y + 16
  if (px + r.width > window.innerWidth - pad) px = x - r.width - 14
  if (py + r.height > window.innerHeight - pad) py = y - r.height - 14
  tipEl.style.left = px + 'px'
  tipEl.style.top = py + 'px'
}
document.addEventListener('mouseover', e => {
  const el = e.target.closest('[data-tip]')
  if (!el) {
    hideTip()
    return
  }
  tipEl.textContent = el.dataset.tip
  tipEl.classList.add('show')
  positionTip(e.clientX, e.clientY)
})
document.addEventListener('mousemove', e => {
  if (tipEl.classList.contains('show')) positionTip(e.clientX, e.clientY)
})
document.addEventListener('click', hideTip)

/* ------------------------------------------------------------------ status */

let statusTimer
function setStatus(msg, kind = '') {
  els.status.textContent = msg
  els.status.className = 'status show' + (kind ? ' ' + kind : '')
  clearTimeout(statusTimer)
  statusTimer = setTimeout(() => els.status.classList.remove('show'), 2600)
}

/* ------------------------------------------------------------------ dirty */

function updateDirty() {
  const keymapNow = serializeKeymap(state.keymap.text, state.keymap.layers)
  const dirty =
    keymapNow !== state.keymap.text ||
    state.conf.text !== state.conf.saved ||
    state.layout.text !== state.layout.saved
  state.dirty = dirty
  els.save.disabled = !dirty
  els.dirtyDot.hidden = !dirty
  document.title = (dirty ? '● ' : '') + 'Lily58'
}

/* ------------------------------------------------------------------ history */

let history = []
let future = []

function snapshot() {
  return {
    layers: structuredClone(state.keymap.layers),
    conf: state.conf.text,
    layout: state.layout.text,
  }
}

function pushHistory() {
  history.push(snapshot())
  if (history.length > 100) history.shift()
  future = []
}

function restore(s) {
  state.keymap.layers = s.layers
  state.conf.text = s.conf
  state.layout.text = s.layout
  render()
}

function undo() {
  if (!history.length) return
  future.push(snapshot())
  restore(history.pop())
  setStatus('Undo')
}

function redo() {
  if (!future.length) return
  history.push(snapshot())
  restore(future.pop())
  setStatus('Redo')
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
  state.conf.saved = cf.text
  state.layout.text = lay.text
  state.layout.saved = lay.text
  history = []
  future = []
  render()
  setStatus('Loaded ' + km.path, 'ok')
}

/* ------------------------------------------------------------------ render */

function render() {
  renderKeymap()
  renderConf()
  renderLayout()
  syncNav()
  updateDirty()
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
    section.className = 'layer-block'

    const head = document.createElement('div')
    head.className = 'layer-head'
    const dot = document.createElement('span')
    dot.className = 'layer-dot'
    dot.style.background = ['#6cb2ff', '#f59e0b', '#a78bfa', '#4ade80', '#fb7185'][li % 5]
    const name = document.createElement('span')
    name.className = 'layer-name'
    name.textContent = layer.name.replace(/_layer$/, '')
    const count = document.createElement('span')
    count.className = 'layer-count'
    count.textContent = `${layer.bindings.bindings.length} keys`
    head.append(dot, name, count)
    section.appendChild(head)
    section.appendChild(renderBoard(li))
    section.appendChild(renderEncoder(li))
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
    key.dataset.ki = String(i)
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
    key.addEventListener('mouseenter', () => {
      document.querySelectorAll(`.key[data-ki="${i}"]`).forEach(el => el.classList.add('hl'))
    })
    key.addEventListener('mouseleave', () => {
      document.querySelectorAll(`.key[data-ki="${i}"]`).forEach(el => el.classList.remove('hl'))
    })
    board.appendChild(key)
  })
  return board
}

function renderEncoder(li) {
  const layer = state.keymap.layers[li]
  const row = document.createElement('div')
  row.className = 'encoder'

  const binding = layer.sensor?.bindings.bindings[0]
  if (!binding) {
    const empty = document.createElement('span')
    empty.className = 'encoder-empty'
    empty.textContent = 'No encoder binding on this layer'
    row.appendChild(empty)
    return row
  }

  const icon = document.createElement('span')
  icon.className = 'encoder-icon'
  icon.textContent = '⟳'
  icon.dataset.tip = 'Rotary encoder for this layer. Pick a behavior and the two keycodes.'
  row.appendChild(icon)

  const label = document.createElement('span')
  label.className = 'encoder-label'
  label.textContent = 'Encoder'
  row.appendChild(label)

  const beh = document.createElement('select')
  beh.className = 'enc-beh'
  beh.dataset.tip = '&inc_dec_kp sends keycodes; &inc_dec_cp sends consumer (media) codes.'
  const known = ['&inc_dec_kp', '&inc_dec_cp']
  const options = known.includes(binding.behavior) ? known : [binding.behavior, ...known]
  for (const v of options) {
    const o = document.createElement('option')
    o.value = v
    o.textContent = v === '&inc_dec_kp' ? 'Key press' : v === '&inc_dec_cp' ? 'Consumer' : v
    beh.appendChild(o)
  }
  beh.value = binding.behavior
  beh.addEventListener('change', () => {
    pushHistory()
    binding.behavior = beh.value
    updateDirty()
    renderKeymap()
    setStatus('Encoder behavior → ' + beh.value, 'ok')
  })
  row.appendChild(beh)

  const dirs = [
    { idx: 0, name: 'CW', tip: 'Clockwise (turn right)' },
    { idx: 1, name: 'CCW', tip: 'Counter-clockwise (turn left)' },
  ]
  for (const d of dirs) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'enc-key'
    btn.dataset.tip = d.tip + ' — click to change the keycode'
    const k = binding.params[d.idx] || ''
    const { main, shift } = labelFor({ behavior: '&kp', params: [k] })
    const dirTag = document.createElement('span')
    dirTag.className = 'enc-dir'
    dirTag.textContent = d.name
    btn.appendChild(dirTag)
    if (shift) {
      const s = document.createElement('span')
      s.className = 'key-shift'
      s.textContent = shift
      btn.appendChild(s)
    }
    const m = document.createElement('span')
    m.className = 'key-main'
    m.textContent = main || '—'
    btn.appendChild(m)
    btn.addEventListener('click', () => openEncoderEditor(li, d.idx))
    row.appendChild(btn)
  }

  return row
}

function renderConf() {
  const list = els.settingsList
  list.replaceChildren()

  for (const opt of CONF_TOGGLES) {
    const on = new RegExp(`^[ \\t]*${opt.name}=y[ \\t]*$`, 'm').test(state.conf.text)
    const row = document.createElement('label')
    row.className = 'setting'
    row.dataset.conf = opt.name
    row.dataset.type = 'bool'
    row.dataset.tip = opt.tip

    const name = document.createElement('span')
    name.className = 'setting-name'
    name.textContent = opt.label
    const desc = document.createElement('span')
    desc.className = 'setting-desc'
    desc.textContent = opt.name
    const cb = document.createElement('input')
    cb.type = 'checkbox'
    cb.checked = on
    cb.addEventListener('change', () => setConfToggle(opt, cb.checked))
    row.append(name, desc, cb)
    list.appendChild(row)
  }

  for (const opt of CONF_NUMBERS) {
    const m = new RegExp(`^[ \\t]*${opt.name}=(\\d+)[ \\t]*$`, 'm').exec(state.conf.text)
    const row = document.createElement('label')
    row.className = 'setting setting-number'
    row.dataset.conf = opt.name
    row.dataset.type = 'number'
    row.dataset.tip = opt.tip

    const name = document.createElement('span')
    name.className = 'setting-name'
    name.textContent = opt.label
    const desc = document.createElement('span')
    desc.className = 'setting-desc'
    desc.textContent = opt.name
    const inp = document.createElement('input')
    inp.type = 'number'
    inp.min = '0'
    inp.placeholder = opt.placeholder || ''
    inp.value = m ? m[1] : ''
    inp.addEventListener('change', () => setConfNumber(opt.name, inp.value))
    row.append(name, desc, inp)
    list.appendChild(row)
  }

  els.confRaw.value = state.conf.text
}

function syncSettingsControls() {
  els.settingsList.querySelectorAll('[data-conf]').forEach(row => {
    const name = row.dataset.conf
    const input = row.querySelector('input')
    if (!input) return
    if (row.dataset.type === 'bool') {
      input.checked = new RegExp(`^[ \\t]*${name}=y[ \\t]*$`, 'm').test(state.conf.text)
    } else {
      const m = new RegExp(`^[ \\t]*${name}=(\\d+)[ \\t]*$`, 'm').exec(state.conf.text)
      input.value = m ? m[1] : ''
    }
  })
}

function renderLayout() {
  els.layoutRaw.value = state.layout.text
}

/* ------------------------------------------------------------------ modal bits */

function dlgLabel(text, tip) {
  const row = document.createElement('div')
  row.className = 'dlg-label-row'
  const lab = document.createElement('span')
  lab.className = 'dlg-label'
  lab.textContent = text
  row.appendChild(lab)
  if (tip) {
    const q = document.createElement('span')
    q.className = 'dlg-hint'
    q.textContent = '?'
    q.dataset.tip = tip
    row.appendChild(q)
  }
  return row
}

function selectInput(options, value, onChange) {
  const sel = document.createElement('select')
  sel.className = 'param-input'
  options.forEach(([val, label]) => {
    const o = document.createElement('option')
    o.value = val
    o.textContent = label
    sel.appendChild(o)
  })
  sel.value = value
  sel.addEventListener('change', () => onChange(sel.value))
  return sel
}

function keycodeChips(onPick) {
  const wrap = document.createElement('div')
  wrap.className = 'chips'
  KEYCODE_GROUPS.forEach(group => {
    const g = document.createElement('div')
    g.className = 'chip-group'
    const label = document.createElement('span')
    label.className = 'chip-label'
    label.textContent = group.name
    g.appendChild(label)
    const row = document.createElement('div')
    row.className = 'chip-row'
    group.codes.forEach(code => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'chip'
      b.textContent = prettyKey(code)
      b.dataset.tip = code
      b.addEventListener('click', () => onPick(code))
      row.appendChild(b)
    })
    g.appendChild(row)
    wrap.appendChild(g)
  })
  return wrap
}

function keycodeField(initialValue, onChange) {
  const wrap = document.createElement('div')
  wrap.className = 'kf'
  wrap.appendChild(dlgLabel('Keycode', 'The ZMK keycode. Type to search, or tap a quick key below.'))

  const inp = document.createElement('input')
  inp.className = 'param-input'
  inp.setAttribute('list', 'keycodes')
  inp.autocomplete = 'off'
  inp.spellcheck = false
  inp.value = initialValue || ''
  wrap.appendChild(inp)

  const hint = document.createElement('div')
  hint.className = 'shift-hint'
  wrap.appendChild(hint)

  function syncHint() {
    const k = inp.value.trim()
    const s = SHIFT_MAP[k]
    hint.textContent = s ? `Shift: ${s}` : ''
    hint.hidden = !s
  }
  inp.addEventListener('input', () => {
    syncHint()
    onChange(inp.value.trim())
  })
  syncHint()

  wrap.appendChild(keycodeChips(code => {
    inp.value = code
    syncHint()
    onChange(code)
    inp.focus()
  }))

  return { node: wrap, getValue: () => inp.value.trim(), focus: () => inp.focus() }
}

function showError(el, msg) {
  el.textContent = msg
  el.hidden = false
}

function validateBinding(b) {
  if (!b) return 'Pick a behavior first.'
  if (b.behavior === '&kp' && !b.params[0]) return 'Enter a keycode.'
  if (b.behavior === '&mo' && !b.params[0]) return 'Choose a layer.'
  if (b.behavior === '&lt' && (!b.params[0] || !b.params[1])) return 'Choose a layer and a keycode.'
  if (b.behavior === '&bt' && !b.params[0]) return 'Choose a Bluetooth action.'
  if (b.behavior === '&ext_power' && !b.params[0]) return 'Choose a power action.'
  return ''
}

function makeOverlay(inner) {
  const overlay = document.createElement('div')
  overlay.className = 'overlay'
  overlay.innerHTML = inner
  document.body.appendChild(overlay)
  return overlay
}

function wireClose(overlay, onKey) {
  const close = () => {
    overlay.remove()
    document.removeEventListener('keydown', onKey)
  }
  overlay.addEventListener('click', e => {
    if (e.target === overlay) close()
  })
  document.addEventListener('keydown', onKey)
  return close
}

/* ------------------------------------------------------------------ key editor */

function openEditor(li, ki) {
  const layer = state.keymap.layers[li]
  const binding = layer.bindings.bindings[ki]

  let current = { behavior: binding.behavior, params: [...binding.params], raw: rawFor(binding) }

  const overlay = makeOverlay(`
    <div class="dialog dialog-edit" role="dialog" aria-modal="true">
      <div class="dlg-head">
        <h3>${escapeHtml(layer.name.replace(/_layer$/, ''))}</h3>
        <span class="dlg-sub">key ${ki + 1}</span>
      </div>

      <div class="preview">
        <div class="preview-cap" id="pv-cap" data-tip="A live preview of what this key will look like on the board."></div>
        <div class="preview-meta">
          <div class="preview-beh" id="pv-beh"></div>
          <code class="preview-raw" id="pv-raw"></code>
        </div>
      </div>

      <div class="dlg-label-row">
        <span class="dlg-label">Behavior</span>
        <span class="dlg-hint" data-tip="What this key does when pressed or held. Hover each option for details.">?</span>
      </div>
      <div class="beh-list" id="beh-list"></div>

      <div id="params-area"></div>

      <div class="dlg-error" id="dlg-error" hidden></div>
      <div class="row">
        <button id="ed-cancel" type="button">Cancel</button>
        <button id="ed-apply" class="primary" type="button">Apply</button>
      </div>
    </div>`)

  const behList = overlay.querySelector('#beh-list')
  const paramsArea = overlay.querySelector('#params-area')
  const pvCap = overlay.querySelector('#pv-cap')
  const pvBeh = overlay.querySelector('#pv-beh')
  const pvRaw = overlay.querySelector('#pv-raw')
  const errorEl = overlay.querySelector('#dlg-error')

  function computeBinding() {
    if (current.behavior === '__custom__') {
      const toks = (current.raw || '').trim().split(/\s+/).filter(Boolean)
      if (!toks.length) return null
      return { behavior: toks[0], params: toks.slice(1) }
    }
    return { behavior: current.behavior, params: current.params }
  }

  function updatePreview() {
    const b = computeBinding()
    pvCap.replaceChildren()
    if (!b) {
      pvCap.className = 'preview-cap'
      pvBeh.textContent = ''
      pvRaw.textContent = '—'
      return
    }
    const k = kind(b)
    pvCap.className = 'preview-cap' + (k === 'key' ? '' : ' ' + k)
    const { main, shift } = labelFor(b)
    if (shift) {
      const s = document.createElement('span')
      s.className = 'key-shift'
      s.textContent = shift
      pvCap.appendChild(s)
    }
    const m = document.createElement('span')
    m.className = 'key-main'
    m.textContent = main
    pvCap.appendChild(m)
    pvBeh.textContent = BEHAVIORS.find(x => x.v === b.behavior)?.name || b.behavior
    pvRaw.textContent = rawFor(b)
  }

  function buildParams(def) {
    paramsArea.replaceChildren()
    if (!def.params) return

    if (def.params === 'keycode') {
      const field = keycodeField(current.params[0] || '', v => {
        current.params = [v]
        updatePreview()
      })
      paramsArea.appendChild(field.node)
    } else if (def.params === 'layer') {
      paramsArea.appendChild(dlgLabel('Layer', 'The layer this key switches to while held.'))
      const opts = state.keymap.layers.map((L, i) => [String(i), `${i} · ${shortLayer(i)}`])
      paramsArea.appendChild(selectInput(opts, current.params[0] || '1', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'layerKey') {
      paramsArea.appendChild(dlgLabel('Layer', 'The layer this key switches to while held.'))
      const lopts = state.keymap.layers.map((L, i) => [String(i), `${i} · ${shortLayer(i)}`])
      paramsArea.appendChild(selectInput(lopts, current.params[0] || '1', v => {
        current.params = [v, current.params[1] || '']
        updatePreview()
      }))
      const field = keycodeField(current.params[1] || '', v => {
        current.params = [current.params[0] || '1', v]
        updatePreview()
      })
      paramsArea.appendChild(field.node)
    } else if (def.params === 'bt') {
      paramsArea.appendChild(dlgLabel('Profile', 'Which paired device slot to switch to, or clear the current one.'))
      const opts = [
        ['BT_SEL 0', 'Profile 1'], ['BT_SEL 1', 'Profile 2'], ['BT_SEL 2', 'Profile 3'],
        ['BT_SEL 3', 'Profile 4'], ['BT_SEL 4', 'Profile 5'], ['BT_CLR', 'Clear current'],
      ]
      paramsArea.appendChild(selectInput(opts, current.params.join(' ') || 'BT_SEL 0', v => {
        current.params = v.split(' ')
        updatePreview()
      }))
    } else if (def.params === 'power') {
      paramsArea.appendChild(dlgLabel('Action', 'Turn external power on, off, or toggle it.'))
      const opts = [['EP_ON', 'On'], ['EP_OFF', 'Off'], ['EP_TOG', 'Toggle']]
      paramsArea.appendChild(selectInput(opts, current.params[0] || 'EP_ON', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'raw') {
      paramsArea.appendChild(dlgLabel('Binding', 'A full ZMK binding, e.g. &mt LSHFT A (mod-tap).'))
      const inp = document.createElement('input')
      inp.className = 'param-input'
      inp.autocomplete = 'off'
      inp.spellcheck = false
      inp.value = current.raw
      inp.addEventListener('input', () => {
        current.raw = inp.value
        updatePreview()
      })
      paramsArea.appendChild(inp)
    }
  }

  function selectBehavior(def, btn) {
    behList.querySelectorAll('.beh-option').forEach(o => o.classList.remove('selected'))
    btn.classList.add('selected')
    errorEl.hidden = true
    const prev = computeBinding()
    current.behavior = def.v
    if (def.params === 'raw') {
      current.raw = prev ? rawFor(prev) : ''
    } else {
      current.params = def.params === 'bt' ? ['BT_SEL', '0']
        : def.params === 'power' ? ['EP_ON']
        : def.params === 'layer' ? ['1']
        : def.params === 'layerKey' ? ['1', '']
        : ['']
    }
    buildParams(def)
    updatePreview()
  }

  BEHAVIORS.forEach(def => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'beh-option'
    btn.dataset.tip = def.tip
    btn.innerHTML = `<span class="beh-icon">${def.icon}</span><span class="beh-text"><span class="beh-name">${def.name}</span><span class="beh-desc">${def.desc}</span></span>`
    btn.addEventListener('click', () => selectBehavior(def, btn))
    behList.appendChild(btn)
  })

  const known = BEHAVIORS.find(x => x.v === binding.behavior)
  const initDef = known || BEHAVIORS[BEHAVIORS.length - 1]
  if (known) {
    current.params = [...binding.params]
  } else {
    current.raw = rawFor(binding)
  }
  buildParams(initDef)
  behList.children[BEHAVIORS.indexOf(initDef)].classList.add('selected')
  updatePreview()

  function apply() {
    const b = computeBinding()
    const err = validateBinding(b)
    if (err) {
      showError(errorEl, err)
      return
    }
    pushHistory()
    binding.behavior = b.behavior
    binding.params = b.params
    updateDirty()
    close()
    renderKeymap()
    setStatus(`Edited ${layer.name.replace(/_layer$/, '')} key ${ki + 1}`, 'ok')
  }

  function onKey(e) {
    if (e.key === 'Escape') close()
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') apply()
  }

  const close = wireClose(overlay, onKey)
  overlay.querySelector('#ed-cancel').addEventListener('click', close)
  overlay.querySelector('#ed-apply').addEventListener('click', apply)

  const firstInput = paramsArea.querySelector('input, select')
  if (firstInput) {
    firstInput.focus()
    if (firstInput.tagName === 'INPUT') firstInput.select()
  }
}

/* ------------------------------------------------------------------ encoder editor */

function openEncoderEditor(li, idx) {
  const layer = state.keymap.layers[li]
  const binding = layer.sensor?.bindings.bindings[0]
  if (!binding) return

  let value = binding.params[idx] || ''
  const dirName = idx === 0 ? 'Clockwise' : 'Counter-clockwise'

  const overlay = makeOverlay(`
    <div class="dialog dialog-edit" role="dialog" aria-modal="true">
      <div class="dlg-head">
        <h3>Encoder</h3>
        <span class="dlg-sub">${escapeHtml(layer.name.replace(/_layer$/, ''))} · ${dirName}</span>
      </div>
      <div class="preview">
        <div class="preview-cap" id="pv-cap"></div>
        <div class="preview-meta">
          <div class="preview-beh">${dirName}</div>
          <code class="preview-raw" id="pv-raw"></code>
        </div>
      </div>
      <div id="params-area"></div>
      <div class="dlg-error" id="dlg-error" hidden></div>
      <div class="row">
        <button id="ed-cancel" type="button">Cancel</button>
        <button id="ed-apply" class="primary" type="button">Apply</button>
      </div>
    </div>`)

  const pvCap = overlay.querySelector('#pv-cap')
  const pvRaw = overlay.querySelector('#pv-raw')
  const paramsArea = overlay.querySelector('#params-area')
  const errorEl = overlay.querySelector('#dlg-error')

  function updatePreview() {
    pvCap.replaceChildren()
    const k = kind({ behavior: '&kp', params: [value] })
    pvCap.className = 'preview-cap' + (k === 'key' ? '' : ' ' + k)
    const { main, shift } = labelFor({ behavior: '&kp', params: [value] })
    if (shift) {
      const s = document.createElement('span')
      s.className = 'key-shift'
      s.textContent = shift
      pvCap.appendChild(s)
    }
    const m = document.createElement('span')
    m.className = 'key-main'
    m.textContent = main || '—'
    pvCap.appendChild(m)
    pvRaw.textContent = value ? '&kp ' + value : '—'
  }

  const field = keycodeField(value, v => {
    value = v
    updatePreview()
  })
  paramsArea.appendChild(field.node)
  updatePreview()

  function apply() {
    if (!value) {
      showError(errorEl, 'Enter a keycode.')
      return
    }
    pushHistory()
    binding.params[idx] = value
    updateDirty()
    close()
    renderKeymap()
    setStatus(`Encoder ${dirName} → ${value}`, 'ok')
  }

  function onKey(e) {
    if (e.key === 'Escape') close()
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') apply()
  }

  const close = wireClose(overlay, onKey)
  overlay.querySelector('#ed-cancel').addEventListener('click', close)
  overlay.querySelector('#ed-apply').addEventListener('click', apply)
  field.focus()
}

/* ------------------------------------------------------------------ help */

function openHelp() {
  const overlay = makeOverlay(`
    <div class="dialog dialog-help" role="dialog" aria-modal="true">
      <div class="dlg-head">
        <h3>How to use</h3>
        <span class="dlg-sub">offline Lily58 editor</span>
      </div>
      <div class="help-grid">
        <div><b>Edit a key</b><p>Click any keycap to choose what it does. Every layer is shown at once; hovering a key highlights the same key on the other layers.</p></div>
        <div><b>Encoder</b><p>Use the row under each layer to set the clockwise and counter-clockwise actions.</p></div>
        <div><b>Settings</b><p>Toggle common ZMK options or edit the raw <code>.conf</code> directly.</p></div>
        <div><b>Layout</b><p>Edit the ZMK Studio physical layout JSON.</p></div>
        <div><b>Save</b><p>One Save writes all three files. <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> undo and redo keymap edits.</p></div>
        <div><b>Build</b><p><code>./scripts/build-firmware.sh</code> builds the UF2s in Docker — fully offline after the first run.</p></div>
      </div>
      <div class="row"><button id="help-close" class="primary" type="button">Got it</button></div>
    </div>`)

  function onKey(e) {
    if (e.key === 'Escape') close()
  }
  const close = wireClose(overlay, onKey)
  overlay.querySelector('#help-close').addEventListener('click', close)
}

/* ------------------------------------------------------------------ settings */

function setConfToggle(opt, on) {
  pushHistory()
  let t = state.conf.text
  const names = [opt.name, ...(opt.also || [])]
  for (const name of names) {
    const onRe = new RegExp(`^[ \\t]*${name}=y[ \\t]*$`, 'm')
    const offRe = new RegExp(`^[# \\t]*${name}=y[ \\t]*$`, 'm')
    if (on) {
      t = offRe.test(t) ? t.replace(offRe, `${name}=y`) : t.trimEnd() + `\n${name}=y\n`
    } else {
      t = t.replace(onRe, `# ${name}=y`)
    }
  }
  state.conf.text = t
  renderConf()
  updateDirty()
}

function setConfNumber(name, value) {
  pushHistory()
  let t = state.conf.text
  if (value === '' || value == null) {
    t = t.replace(new RegExp(`^[# \\t]*${name}=.*\\n?`, 'm'), '')
  } else {
    const line = `${name}=${value}`
    const lineRe = new RegExp(`^[# \\t]*${name}=.*$`, 'm')
    t = lineRe.test(t) ? t.replace(lineRe, line) : t.trimEnd() + `\n${line}\n`
  }
  state.conf.text = t
  renderConf()
  updateDirty()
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
  state.conf.saved = state.conf.text
  state.layout.saved = state.layout.text
  history = []
  future = []
  updateDirty()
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
els.help.addEventListener('click', openHelp)

let rawSession = false
els.confRaw.addEventListener('focus', () => { rawSession = false })
els.confRaw.addEventListener('input', () => {
  if (!rawSession) {
    pushHistory()
    rawSession = true
  }
  state.conf.text = els.confRaw.value
  syncSettingsControls()
  updateDirty()
})

els.layoutRaw.addEventListener('focus', () => { rawSession = false })
els.layoutRaw.addEventListener('input', () => {
  if (!rawSession) {
    pushHistory()
    rawSession = true
  }
  state.layout.text = els.layoutRaw.value
  updateDirty()
})

document.addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
  if (document.querySelector('.overlay')) return
  const tag = document.activeElement?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  e.preventDefault()
  if (e.shiftKey) redo()
  else undo()
})

window.addEventListener('beforeunload', e => {
  if (state.dirty) {
    e.preventDefault()
    e.returnValue = ''
  }
})

load().catch(err => setStatus('Load failed: ' + err.message, 'error'))
