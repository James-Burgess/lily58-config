// Key-editing UI. `openKeyEditor` renders into the persistent inspector panel
// (right half of the screen); the encoder and help dialogs stay as small modals.
//
// Built from the primitives in ui.mjs and the metadata in keys.mjs.

import { h, makeOverlay, wireClose, dlgLabel, selectInput, keycodePicker, modifierSelect } from './ui.mjs'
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

export function openKeyEditor({ title, subtitle, binding, layers, panel, onApply, onClose }) {
  const nameFn = n => layerLabel(layers[n], n)
  const current = { behavior: binding.behavior, params: [...binding.params], raw: rawFor(binding) }
  let closed = false

  panel.replaceChildren()
  panel.hidden = false

  /* ---- chrome ---- */
  const head = h('div', { class: 'insp-head' },
    h('div', { class: 'insp-title' },
      h('h3', { text: title }),
      h('span', { class: 'insp-sub', text: subtitle })),
    h('button', { type: 'button', class: 'insp-close', text: '✕', title: 'Close (Esc)', 'aria-label': 'Close' }))

  const pvCap = h('div', { class: 'preview-cap', id: 'pv-cap' })
  const pvBeh = h('div', { class: 'preview-beh' })
  const pvRaw = h('code', { class: 'preview-raw' })
  const preview = h('div', { class: 'insp-preview' },
    pvCap,
    h('div', { class: 'preview-meta' }, pvBeh, pvRaw))

  const behList = h('div', { class: 'beh-list' })
  const paramsArea = h('div', { id: 'params-area' })
  const paramTip = h('div', { class: 'param-tip' })
  const errorEl = h('div', { class: 'dlg-error', hidden: true })

  const footer = h('div', { class: 'insp-foot' },
    errorEl,
    h('div', { class: 'row' },
      h('button', { id: 'ed-cancel', type: 'button', text: 'Cancel' }),
      h('button', { id: 'ed-apply', type: 'button', class: 'primary', text: 'Apply' })))

  panel.append(
    head, preview,
    h('div', { class: 'dlg-label-row' },
      h('span', { class: 'dlg-label', text: 'Behavior' }),
      h('span', { class: 'dlg-hint', text: '?', tip: 'What this key does when pressed or held. Pick a category, then a behavior — each explains itself below.' })),
    behList,
    h('div', { class: 'params-head', text: 'Parameters' }),
    paramTip,
    paramsArea,
    footer)

  /* ---- state ---- */
  const computeBinding = () => {
    if (current.behavior === '__custom__') {
      const toks = (current.raw || '').trim().split(/\s+/).filter(Boolean)
      if (!toks.length) return null
      return { behavior: toks[0], params: toks.slice(1) }
    }
    return { behavior: current.behavior, params: current.params }
  }

  const updatePreview = () => {
    const b = computeBinding()
    pvBeh.textContent = b ? (BEHAVIORS.find(x => x.v === b.behavior)?.name || b.behavior) : ''
    pvRaw.textContent = b ? rawFor(b) : '—'
    fillCap(pvCap, b || { behavior: '&none', params: [] }, nameFn)
  }

  /* ---- behavior list ---- */
  let selectedDef = BEHAVIORS.find(x => x.v === binding.behavior) || BEHAVIORS[BEHAVIORS.length - 1]

  const selectBehavior = def => {
    selectedDef = def
    behList.querySelectorAll('.beh-card').forEach(c => c.classList.toggle('selected', c.dataset.v === def.v))
    errorEl.hidden = true
    const prev = computeBinding()
    current.behavior = def.v
    const defaults = {
      keycode: [''], layer: ['1'], layerKey: ['1', ''], modKey: ['LSHFT', ''],
      mod: ['LSHFT'], bt: ['BT_SEL', '0'], power: ['EP_ON'], out: ['OUT_USB'],
      rgb: ['RGB_TOG'], bl: ['BL_ON'], none: [], raw: [],
    }
    if (def.params === 'raw') current.raw = prev ? rawFor(prev) : ''
    else current.params = [...(defaults[def.params] || [])]
    paramTip.textContent = def.tip
    buildParams(def)
    updatePreview()
  }

  for (const group of BEHAVIOR_GROUPS) {
    const cards = behaviorsIn(group).map(def => {
      const card = h('button', {
        type: 'button',
        class: 'beh-card' + (def.v === selectedDef.v ? ' selected' : ''),
        dataset: { v: def.v },
        tip: def.tip,
      },
        h('span', { class: 'beh-card-icon', text: def.icon }),
        h('span', { class: 'beh-card-body' },
          h('span', { class: 'beh-card-name', text: def.name }),
          h('span', { class: 'beh-card-desc', text: def.desc })))
      card.addEventListener('click', () => selectBehavior(def))
      return card
    })
    behList.appendChild(h('div', { class: 'beh-group' },
      h('span', { class: 'beh-group-label', text: group }), ...cards))
  }

  /* ---- parameter editors ---- */
  const layerOptions = () => layers.map((L, i) => [String(i), `${i} · ${layerLabel(L, i)}`])

  const buildParams = def => {
    paramsArea.replaceChildren()
    if (def.params === 'keycode') {
      paramsArea.appendChild(keycodePicker(current.params[0] || '', v => {
        current.params = [v]
        updatePreview()
      }, { filter: keycodeFilter(current.behavior) }).node)
    } else if (def.params === 'layer') {
      paramsArea.appendChild(dlgLabel('Layer', 'The layer this key switches to.'))
      paramsArea.appendChild(selectInput(layerOptions(), current.params[0] || '1', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'layerKey') {
      paramsArea.appendChild(dlgLabel('Layer', 'The layer this key switches to while held.'))
      paramsArea.appendChild(selectInput(layerOptions(), current.params[0] || '1', v => {
        current.params = [v, current.params[1] || '']
        updatePreview()
      }))
      paramsArea.appendChild(dlgLabel('Tap key', 'The key a quick tap types.'))
      paramsArea.appendChild(keycodePicker(current.params[1] || '', v => {
        current.params = [current.params[0] || '1', v]
        updatePreview()
      }).node)
    } else if (def.params === 'modKey') {
      paramsArea.appendChild(dlgLabel('Modifier (hold)', 'The modifier applied while this key is held.'))
      paramsArea.appendChild(modifierSelect(current.params[0] || 'LSHFT', v => {
        current.params = [v, current.params[1] || '']
        updatePreview()
      }))
      paramsArea.appendChild(dlgLabel('Tap key', 'The key a quick tap types.'))
      paramsArea.appendChild(keycodePicker(current.params[1] || '', v => {
        current.params = [current.params[0] || 'LSHFT', v]
        updatePreview()
      }).node)
    } else if (def.params === 'mod') {
      paramsArea.appendChild(dlgLabel('Modifier', 'The one-shot modifier.'))
      paramsArea.appendChild(modifierSelect(current.params[0] || 'LSHFT', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'bt') {
      paramsArea.appendChild(dlgLabel('Profile', 'Which paired device slot to switch to, or clear the current one.'))
      paramsArea.appendChild(selectInput(BT_OPTIONS, current.params.join(' ') || 'BT_SEL 0', v => {
        current.params = v.split(' ')
        updatePreview()
      }))
    } else if (def.params === 'power') {
      paramsArea.appendChild(dlgLabel('Action', 'Turn external power on, off, or toggle it.'))
      paramsArea.appendChild(selectInput(POWER_OPTIONS, current.params[0] || 'EP_ON', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'out') {
      paramsArea.appendChild(dlgLabel('Output', 'Where keystrokes are sent.'))
      paramsArea.appendChild(selectInput(OUT_OPTIONS, current.params[0] || 'OUT_USB', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'rgb') {
      paramsArea.appendChild(dlgLabel('Command', 'The underglow command.'))
      paramsArea.appendChild(selectInput(RGB_OPTIONS, current.params[0] || 'RGB_TOG', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'bl') {
      paramsArea.appendChild(dlgLabel('Command', 'The backlight command.'))
      paramsArea.appendChild(selectInput(BL_OPTIONS, current.params[0] || 'BL_ON', v => {
        current.params = [v]
        updatePreview()
      }))
    } else if (def.params === 'raw') {
      paramsArea.appendChild(dlgLabel('Binding', 'A full ZMK binding, e.g. &mt LSHFT A, or a custom &macro / &td name.'))
      const inp = h('input', { class: 'param-input', autocomplete: 'off', spellcheck: 'false', value: current.raw })
      inp.addEventListener('input', () => {
        current.raw = inp.value
        updatePreview()
      })
      paramsArea.appendChild(inp)
    } else {
      paramsArea.appendChild(h('p', { class: 'param-none', text: 'No parameters — this behavior takes effect as-is.' }))
    }
  }

  /* ---- init ---- */
  paramTip.textContent = selectedDef.tip
  buildParams(selectedDef)
  updatePreview()

  /* ---- actions ---- */
  const onKey = e => {
    if (e.key === 'Escape') close()
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') apply()
  }

  const close = () => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKey)
    panel.replaceChildren()
    panel.hidden = true
    onClose?.()
  }

  const apply = () => {
    const b = computeBinding()
    const err = validateBinding(b, selectedDef)
    if (err) return showError(errorEl, err)
    onApply(b)
    close()
  }

  head.querySelector('.insp-close').addEventListener('click', close)
  footer.querySelector('#ed-cancel').addEventListener('click', close)
  footer.querySelector('#ed-apply').addEventListener('click', apply)
  document.addEventListener('keydown', onKey)

  const first = paramsArea.querySelector('input, select')
  if (first) {
    first.focus()
    if (first.tagName === 'INPUT') first.select()
  }

  return close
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

function helpCard(title, body) {
  return h('div', {}, h('b', { text: title }), h('p', { html: body }))
}

export function openHelp() {
  const dialog = h('div', { class: 'dialog dialog-help', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'dlg-head' },
      h('h3', { text: 'How to use' }),
      h('span', { class: 'dlg-sub', text: 'offline Lily58 editor' })),
    h('div', { class: 'help-grid' },
      helpCard('Edit a key', 'Click any keycap. The inspector opens on the right with every ZMK behavior and keycode, each explained.'),
      helpCard('Plain numbers', 'Pick a number from the Numbers group to type it directly. The small corner symbol is only what Shift would produce — it is not part of the binding.'),
      helpCard('Shift view', 'In the picker, each keycap shows its Shift symbol in the corner — e.g. <code>1</code> → <code>!</code>, <code>;</code> → <code>:</code>. Toggle it off with “Show Shift legend”.'),
      helpCard('Behaviors', 'Beyond &kp, you get hold-tap (<code>&lt</code>, <code>&mt</code>), layers (<code>&mo</code>, <code>&to</code>, <code>&tog</code>, <code>&sl</code>), one-shot <code>&sk</code>, Caps Word, key repeat, Bluetooth, RGB, mouse, and more.'),
      helpCard('Encoder', 'Use the row under each layer to set the clockwise and counter-clockwise actions.'),
      helpCard('Settings', 'Toggle common ZMK options or edit the raw <code>.conf</code> directly.'),
      helpCard('Firmware', 'The <b>Firmware</b> view builds what you see and walks you through flashing it, one half at a time. It knows whether the firmware is older than your edits.'),
      helpCard('Layers', 'Use <b>+ Add layer</b> to append a transparent layer and <b>✕</b> on a layer to remove it.'),
      helpCard('Save & undo', 'One Save writes all three files. <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> undo and redo.')),
    h('div', { class: 'row' },
      h('button', { id: 'help-close', class: 'primary', type: 'button', text: 'Got it' })))

  const overlay = makeOverlay(dialog)
  const close = wireClose(overlay, e => { if (e.key === 'Escape') close() })
  overlay.querySelector('#help-close').addEventListener('click', close)
}
