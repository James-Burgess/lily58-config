import { parseKeymap, serializeKeymap, rawFor, insertLayer as insertLayerText, removeLayer as removeLayerText } from './keymap.mjs'
import { labelFor, kind, layerLabel, COMMON_KEYCODES } from './keys.mjs'
import { h, selectInput } from './ui.mjs'
import { createShell, renderBoard, keyCap, layerBlock, highlightKey, enableDrag } from '/shared/shell.mjs'
import { openKeyEditor, openKeycodeEditor, openHelp } from './editors.mjs'

// Which discovered config this editor is editing (?config=slug). Resolved at
// boot from config/lily58/*/, so new variants need no frontend change.
let CONFIG = new URLSearchParams(location.search).get('config')
const API = (name) => `/api/${name}?config=${CONFIG}`

// Populated at boot: the selected config and which of its files exist.
let config = null
const available = new Set(['keymap'])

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

/* ------------------------------------------------------------------ settings */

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
  keymap: { text: '', saved: '', layers: [] },
  conf: { text: '', saved: '' },
  layout: { text: '', saved: '' },
}

const LEGEND = [
  ['sw-key', 'Key', 'A normal key press'],
  ['sw-mod', 'Modifier', 'Modifier keys (shift, ctrl, alt, gui)'],
  ['sw-nav', 'Navigation', 'Arrows, home/end, page up/down'],
  ['sw-layer', 'Layer', 'Momentary or layer-tap keys'],
  ['sw-holdtap', 'Hold-tap', 'Mod-tap and one-shot modifiers'],
  ['sw-word', 'Built-ins', 'Caps Word, key repeat, grave-escape'],
  ['sw-bt', 'Bluetooth', 'Bluetooth profile keys'],
  ['sw-power', 'Power', 'External power / battery cutoff'],
  ['sw-light', 'Lighting', 'RGB underglow / backlight'],
  ['sw-mouse', 'Mouse', 'Mouse move, scroll, click'],
  ['sw-trans', 'System', 'Transparent, no-op, reset or bootloader'],
]

const shell = createShell({
  brand: 'Lily58',
  legend: LEGEND,
  views: [
    { id: 'keymap', icon: '⌨', label: 'Keymap' },
    {
      id: 'conf', icon: '⚙', label: 'Settings',
      body: `<div class="panel">
        <div id="settings-list" class="settings-list"></div>
        <h2 class="raw-heading">Raw <code id="conf-raw-path">settings</code></h2>
        <textarea id="conf-raw" class="raw" spellcheck="false"></textarea>
      </div>`,
    },
    {
      id: 'layout', icon: '▦', label: 'Layout',
      body: `<div class="panel">
        <p class="hint">Physical layout for ZMK Studio — <code id="layout-raw-path">layout</code>.</p>
        <textarea id="layout-raw" class="raw" spellcheck="false"></textarea>
      </div>`,
    },
  ],
  slug: () => CONFIG,
  onSave: () => save(),
  onReload: () => load(),
  onHelp: openHelp,
  onNavigate: () => render(),
  snapshot: () => ({
    keymapText: state.keymap.text,
    layers: structuredClone(state.keymap.layers),
    conf: state.conf.text,
    layout: state.layout.text,
  }),
  restore: s => {
    state.keymap.text = s.keymapText
    state.keymap.layers = s.layers
    state.conf.text = s.conf
    state.layout.text = s.layout
    render()
  },
})

const els = {
  ...shell.els,
  confRaw: document.getElementById('conf-raw'),
  layoutRaw: document.getElementById('layout-raw'),
  settingsList: document.getElementById('settings-list'),
}
const { setStatus } = shell
const pushHistory = () => shell.history.push()

/* ------------------------------------------------------------------ helpers */

const layerName = n => layerLabel(state.keymap.layers[n], n)

/* ------------------------------------------------------------------ dirty */

function updateDirty() {
  const keymapNow = serializeKeymap(state.keymap.text, state.keymap.layers)
  shell.setDirty(
    keymapNow !== state.keymap.saved ||
      (available.has('conf') && state.conf.text !== state.conf.saved) ||
      (available.has('layout') && state.layout.text !== state.layout.saved),
    config?.title || 'Lily58')
}

/* ------------------------------------------------------------------ load */

async function load() {
  setStatus('Loading…')
  const names = ['keymap', 'conf', 'layout'].filter(n => available.has(n))
  const results = await Promise.all(names.map(async n => {
    const r = await fetch(API(n))
    const data = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`${n}: ${data.error || r.status}`)
    return [n, data]
  }))
  const got = Object.fromEntries(results)

  const km = got.keymap
  state.keymap.text = km.text
  state.keymap.saved = km.text
  state.keymap.layers = parseKeymap(km.text)

  state.conf.text = got.conf?.text ?? ''
  state.conf.saved = state.conf.text
  state.layout.text = got.layout?.text ?? ''
  state.layout.saved = state.layout.text

  shell.history.clear()
    render()
  setStatus('Loaded ' + km.path, 'ok')
}

/* ------------------------------------------------------------------ render */

function render() {
  renderKeymap()
  renderConf()
  renderLayout()
  updateDirty()
  shell.syncNav(available)
}

function renderKeymap() {
  const container = els.keymap
  container.replaceChildren()
  const canRemove = state.keymap.layers.length > 1
  state.keymap.layers.forEach((layer, li) => {
    container.appendChild(layerBlock({
      index: li,
      name: layer.name.replace(/_layer$/, ''),
      count: layer.bindings.bindings.length,
      canRemove,
      onRemove: () => removeLayer(li),
    }, renderBoard(POSITIONS, (p, i) => {
      const b = layer.bindings.bindings[i]
      if (!b) return keyCap({})
      const { main, shift } = labelFor(b, layerName)
      return keyCap({ kind: kind(b), main, shift, title: rawFor(b), index: i, onClick: () => editKey(li, i) })
    }), renderEncoder(li)))
  })

  const addBtn = h('button', {
    type: 'button',
    class: 'layer-add',
    text: '+ Add layer',
    tip: 'Append a new layer (every key transparent). ZMK defaults to 5 layers; more need CONFIG_ZMK_KEYMAP_LAYERS.',
  })
  addBtn.addEventListener('click', addLayer)
  container.appendChild(addBtn)
}

function renderEncoder(li) {
  const layer = state.keymap.layers[li]
  const binding = layer.sensor?.bindings.bindings[0]
  if (!binding) {
    return h('div', { class: 'encoder' }, h('span', { class: 'encoder-empty', text: 'No encoder binding on this layer' }))
  }

  const known = ['&inc_dec_kp', '&inc_dec_cp']
  const beh = selectInput(
    (known.includes(binding.behavior) ? known : [binding.behavior, ...known])
      .map(v => [v, v === '&inc_dec_kp' ? 'Key press' : v === '&inc_dec_cp' ? 'Consumer' : v]),
    binding.behavior,
    v => {
      pushHistory()
      binding.behavior = v
      updateDirty()
      renderKeymap()
      setStatus('Encoder behavior → ' + v, 'ok')
    },
    'enc-beh')
  beh.dataset.tip = '&inc_dec_kp sends keycodes; &inc_dec_cp sends consumer (media) codes.'

  const row = h('div', { class: 'encoder' },
    h('span', { class: 'encoder-icon', text: '⟳', tip: 'Rotary encoder for this layer. Pick a behavior and the two keycodes.' }),
    h('span', { class: 'encoder-label', text: 'Encoder' }),
    beh)

  const dirs = [
    { idx: 0, name: 'CW', tip: 'Clockwise (turn right)' },
    { idx: 1, name: 'CCW', tip: 'Counter-clockwise (turn left)' },
  ]
  for (const d of dirs) {
    const k = binding.params[d.idx] || ''
    const { main, shift } = labelFor({ behavior: '&kp', params: [k] }, layerName)
    const btn = h('button', { type: 'button', class: 'enc-key', tip: d.tip + ' — click to change the keycode' },
      h('span', { class: 'enc-dir', text: d.name }),
      shift ? h('span', { class: 'key-shift', text: shift }) : null,
      h('span', { class: 'key-main', text: main || '—' }))
    btn.addEventListener('click', () => editEncoder(li, d.idx))
    row.appendChild(btn)
  }
  return row
}

function renderConf() {
  const list = els.settingsList
  list.replaceChildren()

  for (const opt of CONF_TOGGLES) {
    const on = new RegExp(`^[ \\t]*${opt.name}=y[ \\t]*$`, 'm').test(state.conf.text)
    const cb = h('input', { type: 'checkbox' })
    cb.checked = on
    cb.addEventListener('change', () => setConfToggle(opt, cb.checked))
    list.appendChild(h('label', { class: 'setting', tip: opt.tip, dataset: { conf: opt.name, type: 'bool' } },
      h('span', { class: 'setting-name', text: opt.label }),
      h('span', { class: 'setting-desc', text: opt.name }),
      cb))
  }

  for (const opt of CONF_NUMBERS) {
    const m = new RegExp(`^[ \\t]*${opt.name}=(\\d+)[ \\t]*$`, 'm').exec(state.conf.text)
    const inp = h('input', { type: 'number', min: '0', placeholder: opt.placeholder || '', value: m ? m[1] : '' })
    inp.addEventListener('change', () => setConfNumber(opt.name, inp.value))
    list.appendChild(h('label', { class: 'setting setting-number', tip: opt.tip, dataset: { conf: opt.name, type: 'number' } },
      h('span', { class: 'setting-name', text: opt.label }),
      h('span', { class: 'setting-desc', text: opt.name }),
      inp))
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

/* ------------------------------------------------------------------ editors */

let closeKeyEditor = null

function editKey(li, ki) {
  const layer = state.keymap.layers[li]
  const binding = layer.bindings.bindings[ki]
  closeKeyEditor?.()
  highlightEditingKey(null)
  highlightEditingKey({ li, ki })
  closeKeyEditor = openKeyEditor({
    title: layerLabel(layer, li),
    subtitle: 'key ' + (ki + 1),
    binding,
    layers: state.keymap.layers,
    panel: els.inspector,
    onApply: b => {
      pushHistory()
      binding.behavior = b.behavior
      binding.params = b.params
      updateDirty()
      renderKeymap()
      highlightEditingKey({ li, ki })
      setStatus(`Edited ${layerLabel(layer, li)} key ${ki + 1}`, 'ok')
    },
    onClose: () => highlightEditingKey(null),
  })
}

const highlightEditingKey = target => highlightKey(els.keymap, target)

function editEncoder(li, idx) {
  const layer = state.keymap.layers[li]
  const binding = layer.sensor?.bindings.bindings[0]
  if (!binding) return
  openKeycodeEditor({
    title: 'Encoder',
    subtitle: `${layerLabel(layer, li)} · ${idx === 0 ? 'Clockwise' : 'Counter-clockwise'}`,
    initial: binding.params[idx] || '',
    onApply: v => {
      pushHistory()
      binding.params[idx] = v
      updateDirty()
      renderKeymap()
      setStatus(`Encoder ${idx === 0 ? 'CW' : 'CCW'} → ${v}`, 'ok')
    },
  })
}

/* ------------------------------------------------------------------ drag */

enableDrag(els.keymap, ({ from, to, copy }) => {
  const a = state.keymap.layers[from.li].bindings.bindings[from.ki]
  const b = state.keymap.layers[to.li].bindings.bindings[to.ki]
  if (!a || !b) return
  pushHistory()
  const moved = { behavior: a.behavior, params: [...a.params] }
  if (!copy) {
    a.behavior = b.behavior
    a.params = [...b.params]
  }
  b.behavior = moved.behavior
  b.params = moved.params
  updateDirty()
  closeKeyEditor?.()
  renderKeymap()
  setStatus(`${copy ? 'Copied' : 'Swapped'} key ${from.ki + 1} ${copy ? 'to' : 'with'} key ${to.ki + 1}`, 'ok')
})

/* ------------------------------------------------------------------ layers */

function nextLayerName() {
  const names = new Set(state.keymap.layers.map(l => l.name))
  let n = state.keymap.layers.length
  while (names.has(`layer_${n}`)) n++
  return `layer_${n}`
}

function addLayer() {
  pushHistory()
  const name = nextLayerName()
  const text = insertLayerText(state.keymap.text, state.keymap.layers, name, POSITIONS.length)
  state.keymap.text = text
  state.keymap.layers = parseKeymap(text)
  updateDirty()
  render()
  setStatus(`Added ${layerLabel(state.keymap.layers[state.keymap.layers.length - 1], state.keymap.layers.length - 1)}`, 'ok')
}

function removeLayer(li) {
  if (state.keymap.layers.length <= 1) return
  pushHistory()
  const label = layerLabel(state.keymap.layers[li], li)
  const text = removeLayerText(state.keymap.text, state.keymap.layers, li)
  state.keymap.text = text
  state.keymap.layers = parseKeymap(text)
  updateDirty()
  render()
  setStatus(`Removed ${label}`, 'ok')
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
    ...(available.has('conf') ? [{ name: 'conf', text: state.conf.text }] : []),
    ...(available.has('layout') ? [{ name: 'layout', text: state.layout.text }] : []),
  ]
  setStatus('Saving…')
  const results = await Promise.all(
    payloads.map(async p => {
      const r = await fetch(API(p.name), {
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
  state.keymap.saved = keymapText
  state.keymap.layers = parseKeymap(keymapText)
  state.conf.saved = state.conf.text
  state.layout.saved = state.layout.text
  shell.history.clear()
    updateDirty()
  setStatus('Saved ✓', 'ok')
  document.dispatchEvent(new CustomEvent('keys:saved'))
}

/* ------------------------------------------------------------------ init */

for (const k of COMMON_KEYCODES) {
  els.keycodes.appendChild(h('option', { value: k }))
}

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

async function boot() {
  const meta = await fetch('/api/configs').then(r => r.json())
  const mine = meta.configs.filter(c => c.board === 'lily58')
  CONFIG = CONFIG || meta.defaults?.lily58 || mine[0]?.slug
  config = mine.find(c => c.slug === CONFIG)
  if (!config) throw new Error(`no Lily58 config "${CONFIG || ''}" in config/lily58/`)
  CONFIG = config.slug

  available.clear()
  for (const name of Object.keys(config.files)) available.add(name)
  available.add('firmware')

  document.title = config.title
  els.foot.textContent = 'Editing ' + config.dir
  document.getElementById('conf-raw-path').textContent = config.files.conf || 'settings'
  document.getElementById('layout-raw-path').textContent = config.files.layout || 'layout'

  await load()
}

boot().catch(err => setStatus('Load failed: ' + err.message, 'error'))
