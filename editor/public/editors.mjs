// Key-editing UI. `openKeyEditor` renders into the persistent inspector panel
// (right half of the screen); the encoder and help dialogs stay as small modals.
//
// Built from the primitives in ui.mjs and the metadata in keys.mjs.

import { h, makeOverlay, wireClose, dlgLabel, selectInput, keycodePicker, modifierSelect } from './ui.mjs'
import { openHelp as sharedHelp } from '/shared/ui.mjs'
import { inspectorFrame, pills } from '/shared/inspector.mjs'
import { BEHAVIORS, BEHAVIOR_GROUPS, behaviorsIn, labelFor, kind, layerLabel, BT_OPTIONS, POWER_OPTIONS, OUT_OPTIONS, RGB_OPTIONS, BL_OPTIONS } from './keys.mjs'
import { rawFor } from './keymap.mjs'

function showError(el, msg) {
  el.textContent = msg
  el.hidden = false
}

/* Restrict the keycode grid for the mouse behaviors, which only accept their
 * own codes (MOVE_* / SCRL_* / MB*). */
function keycodeFilter(behavior) {
  if (behavior === '&mmv') return ['Mouse move']
  if (behavior === '&msc') return ['Mouse scroll']
  if (behavior === '&mkp') return ['Mouse buttons']
  return undefined
}

/* What a given behavior's `params` editor needs to be complete. */
function requiredFor(def) {
  switch (def.params) {
    case 'keycode':
    case 'mod':
    case 'layer':
    case 'bt':
    case 'power':
    case 'out':
    case 'rgb':
    case 'bl':
      return 1
    case 'layerKey':
    case 'modKey':
      return 2
    default:
      return 0
  }
}

function validateBinding(b, def) {
  if (!b) return 'Pick a behavior first.'
  if (def.params === 'raw') return b.params.length ? '' : 'Type a binding.'
  const need = requiredFor(def)
  for (let i = 0; i < need; i++) {
    if (!b.params[i] || !String(b.params[i]).trim()) {
      const what = def.params === 'layerKey' ? 'a layer and a keycode'
        : def.params === 'modKey' ? 'a modifier and a keycode'
        : 'a value'
      return `Choose ${what}.`
    }
  }
  return ''
}

/* Fill a `.preview-cap` element to mirror a binding, Shift legend included. */
function fillCap(cap, b, nameFn) {
  cap.replaceChildren()
  const k = kind(b)
  cap.className = 'preview-cap' + (k === 'key' ? '' : ' ' + k)
  const { main, shift } = labelFor(b, nameFn)
  if (shift) cap.appendChild(h('span', { class: 'key-shift', text: shift }))
  cap.appendChild(h('span', { class: 'key-main', text: main || '—' }))
}

/* ------------------------------------------------------------------ key editor (panel) */

// Behaviors are grouped into a handful of tabs so nothing needs scrolling past.
const TABS = [
  { id: 'keys', label: 'Keys', groups: ['Typing'] },
  { id: 'layers', label: 'Layers', groups: ['Layers'] },
  { id: 'holdtap', label: 'Hold-tap', groups: ['Hold-tap', 'One-shot'] },
  { id: 'system', label: 'System', groups: ['Built-ins', 'Wireless', 'Power / reset', 'Misc'] },
  { id: 'extras', label: 'RGB & mouse', groups: ['Lighting', 'Mouse'] },
  { id: 'custom', label: 'Custom', groups: ['Custom'] },
]
const tabOf = def => (TABS.find(t => t.groups.includes(def.group)) || TABS[0]).id
const defsOf = tab => tab.groups.flatMap(behaviorsIn)

const DEFAULTS = {
  keycode: [''], layer: ['1'], layerKey: ['1', ''], modKey: ['LSHFT', ''],
  mod: ['LSHFT'], bt: ['BT_SEL', '0'], power: ['EP_ON'], out: ['OUT_USB'],
  rgb: ['RGB_TOG'], bl: ['BL_ON'], none: [], raw: [],
}

const MOD_LABELS = { LSHFT: 'L Shift', RSHFT: 'R Shift', LCTRL: 'L Ctrl', RCTRL: 'R Ctrl', LALT: 'L Alt', RALT: 'R Alt', LGUI: 'L Gui', RGUI: 'R Gui' }
const MODS = Object.entries(MOD_LABELS)

// Single-choice pills for a list of [value, label] options.
const choice = (options, value, onPick) =>
  pills(options.map(([id, label]) => ({ id, label })), value, it => onPick(it.id))

/* Every choice applies straight away through `onApply`; the binding object is
 * kept in sync by the caller, and the preview mirrors it. */
export function openKeyEditor({ title, subtitle, binding, layers, panel, onApply, onClose }) {
  const nameFn = n => layerLabel(layers[n], n)
  const customDef = BEHAVIORS.find(x => x.v === '__custom__')
  let def = BEHAVIORS.find(x => x.v === binding.behavior) || customDef
  const draft = { params: [...binding.params], raw: rawFor(binding) }

  const computeBinding = () => {
    if (def.v === '__custom__') {
      const toks = (draft.raw || '').trim().split(/\s+/).filter(Boolean)
      return toks.length ? { behavior: toks[0], params: toks.slice(1) } : null
    }
    return { behavior: def.v, params: draft.params }
  }

  const refresh = () => {
    const b = { behavior: binding.behavior, params: binding.params }
    const { main, shift } = labelFor(b, nameFn)
    frame.preview(
      { kind: kind(b), main, shift },
      { label: BEHAVIORS.find(x => x.v === b.behavior)?.name || b.behavior, raw: rawFor(b) })
  }

  const commit = () => {
    const b = computeBinding()
    if (validateBinding(b, def)) return
    onApply(b)
    refresh()
  }

  /* ---- tabs ---- */
  let tipEl
  let paramsArea

  const choose = d => {
    const prev = { behavior: binding.behavior, params: binding.params }
    def = d
    if (d.params === 'raw') draft.raw = rawFor(prev)
    else draft.params = [...(DEFAULTS[d.params] || [])]
    tipEl.textContent = d.tip
    buildParams()
    commit()
  }

  const renderTab = (id, body) => {
    const tab = TABS.find(t => t.id === id)
    const defs = defsOf(tab)
    const inTab = defs.some(d => d.v === def.v)
    if (defs.length > 1) {
      body.appendChild(pills(
        defs.map(d => ({ id: d.v, label: d.name, icon: d.icon, tip: d.tip })),
        inTab ? def.v : null,
        it => choose(defs.find(d => d.v === it.id))))
    } else if (!inTab) {
      // Single-behavior tab: prepare an empty draft; nothing changes until a choice is made.
      def = defs[0]
      draft.params = [...(DEFAULTS[def.params] || [])]
      draft.raw = rawFor({ behavior: binding.behavior, params: binding.params })
    }
    tipEl = h('div', { class: 'param-tip', text: inTab || defs.length === 1 ? def.tip : 'Pick a behavior above.' })
    paramsArea = h('div', { id: 'params-area' })
    body.append(tipEl, paramsArea)
    if (inTab || defs.length === 1) buildParams()
  }

  /* ---- parameter editors ---- */
  const layerOptions = () => layers.map((L, i) => [String(i), `${i} · ${layerLabel(L, i)}`])

  const keyPick = (value, onSet, label = 'Keycode', tip) => {
    const picker = keycodePicker(value, (v, source) => {
      onSet(v)
      if (source === 'pick') commit()
    }, { filter: keycodeFilter(def.v) })
    picker.input.addEventListener('change', commit)
    return [dlgLabel(label, tip), picker.node]
  }

  const buildParams = () => {
    paramsArea.replaceChildren()
    const add = (...n) => paramsArea.append(...n)
    const set = (...p) => { draft.params = p; commit() }
    const key = i => draft.params[i] || ''
    switch (def.params) {
      case 'keycode':
        add(...keyPick(key(0), v => { draft.params = [v] }))
        break
      case 'layer':
        add(dlgLabel('Layer', 'The layer this key switches to.'),
          choice(layerOptions(), key(0) || '1', v => set(v)))
        break
      case 'layerKey':
        add(dlgLabel('Layer', 'The layer this key switches to while held.'),
          choice(layerOptions(), key(0) || '1', v => { draft.params = [v, key(1)]; commit() }),
          ...keyPick(key(1), v => { draft.params = [key(0) || '1', v] }, 'Tap key', 'The key a quick tap types.'))
        break
      case 'modKey':
        add(dlgLabel('Modifier (hold)', 'The modifier applied while this key is held.'),
          choice(MODS, key(0) || 'LSHFT', v => { draft.params = [v, key(1)]; commit() }),
          ...keyPick(key(1), v => { draft.params = [key(0) || 'LSHFT', v] }, 'Tap key', 'The key a quick tap types.'))
        break
      case 'mod':
        add(dlgLabel('Modifier', 'The one-shot modifier.'),
          choice(MODS, key(0) || 'LSHFT', v => set(v)))
        break
      case 'bt':
        add(dlgLabel('Profile', 'Which paired device slot to switch to, or clear the current one.'),
          choice(BT_OPTIONS, draft.params.join(' ') || 'BT_SEL 0', v => { draft.params = v.split(' '); commit() }))
        break
      case 'power':
        add(dlgLabel('Action', 'Turn external power on, off, or toggle it.'), choice(POWER_OPTIONS, key(0) || 'EP_ON', v => set(v)))
        break
      case 'out':
        add(dlgLabel('Output', 'Where keystrokes are sent.'), choice(OUT_OPTIONS, key(0) || 'OUT_USB', v => set(v)))
        break
      case 'rgb':
        add(dlgLabel('Command', 'The underglow command.'), choice(RGB_OPTIONS, key(0) || 'RGB_TOG', v => set(v)))
        break
      case 'bl':
        add(dlgLabel('Command', 'The backlight command.'), choice(BL_OPTIONS, key(0) || 'BL_ON', v => set(v)))
        break
      case 'raw': {
        const inp = h('input', { class: 'param-input', autocomplete: 'off', spellcheck: 'false', value: draft.raw })
        inp.addEventListener('input', () => { draft.raw = inp.value })
        inp.addEventListener('change', commit)
        add(dlgLabel('Binding', 'A full ZMK binding, e.g. &mt LSHFT A, or a custom &macro / &td name. Applies on Enter.'), inp)
        break
      }
      default:
        add(h('p', { class: 'param-none', text: 'No parameters — applied as soon as you pick it.' }))
    }
  }

  const frame = inspectorFrame({ title, subtitle, panel, tabs: TABS, tab: tabOf(def), onTab: renderTab, onClose })
  refresh()
  return frame.close
}

/* ------------------------------------------------------------------ keycode editor (modal, for the encoder) */

export function openKeycodeEditor({ title, subtitle, initial, onApply }) {
  const nameFn = () => ''
  let value = initial || ''

  const pvCap = h('div', { class: 'preview-cap', id: 'pv-cap' })
  const pvRaw = h('code', { class: 'preview-raw' })
  const errorEl = h('div', { class: 'dlg-error', hidden: true })
  const picker = keycodePicker(value, v => {
    value = v
    updatePreview()
  })
  const paramsArea = h('div', { id: 'params-area' }, picker.node)

  const dialog = h('div', { class: 'dialog dialog-edit', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'dlg-head' },
      h('h3', { text: title }),
      h('span', { class: 'dlg-sub', text: subtitle })),
    h('div', { class: 'preview' },
      pvCap,
      h('div', { class: 'preview-meta' },
        h('div', { class: 'preview-beh', text: subtitle }),
        pvRaw)),
    paramsArea,
    footer(errorEl))

  const overlay = makeOverlay(dialog)

  const updatePreview = () => {
    if (!value) {
      pvCap.className = 'preview-cap'
      pvCap.replaceChildren(h('span', { class: 'key-main', text: '—' }))
    } else {
      fillCap(pvCap, { behavior: '&kp', params: [value] }, nameFn)
    }
    pvRaw.textContent = value ? '&kp ' + value : '—'
  }

  const apply = () => {
    if (!value) return showError(errorEl, 'Enter a keycode.')
    onApply(value)
    close()
  }

  const onKey = e => {
    if (e.key === 'Escape') close()
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') apply()
  }

  const close = wireClose(overlay, onKey)
  overlay.querySelector('#ed-cancel').addEventListener('click', close)
  overlay.querySelector('#ed-apply').addEventListener('click', apply)
  picker.focus()
  updatePreview()
}

const footer = errorEl =>
  h('div', { class: 'dlg-foot' },
    errorEl,
    h('div', { class: 'row' },
      h('button', { id: 'ed-cancel', type: 'button', text: 'Cancel' }),
      h('button', { id: 'ed-apply', type: 'button', class: 'primary', text: 'Apply' })))

/* ------------------------------------------------------------------ help */

export function openHelp() {
  sharedHelp('offline Lily58 editor', [
    ['Edit a key', 'Click any keycap. The inspector opens on the right with every ZMK behavior and keycode, each explained.'],
    ['Plain numbers', 'Pick a number from the Numbers group to type it directly. The small corner symbol is only what Shift would produce — it is not part of the binding.'],
    ['Shift view', 'In the picker, each keycap shows its Shift symbol in the corner — e.g. <code>1</code> → <code>!</code>, <code>;</code> → <code>:</code>. Toggle it off with “Show Shift legend”.'],
    ['Behaviors', 'Beyond &kp, you get hold-tap (<code>&lt</code>, <code>&mt</code>), layers (<code>&mo</code>, <code>&to</code>, <code>&tog</code>, <code>&sl</code>), one-shot <code>&sk</code>, Caps Word, key repeat, Bluetooth, RGB, mouse, and more.'],
    ['Encoder', 'Use the row under each layer to set the clockwise and counter-clockwise actions.'],
    ['Settings', 'Toggle common ZMK options or edit the raw <code>.conf</code> directly.'],
    ['Firmware', 'The <b>Firmware</b> view builds what you see and walks you through flashing it, one half at a time. It knows whether the firmware is older than your edits.'],
    ['Layers', 'Use <b>+ Add layer</b> to append a transparent layer and <b>✕</b> on a layer to remove it.'],
    ['Save & undo', 'One Save writes all three files. <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> undo and redo.'],
  ])
}
