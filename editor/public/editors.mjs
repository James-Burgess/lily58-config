// Key-editing dialogs. These are the modal "components" for editing a key's
// binding and the rotary encoder's keycodes. They are built from the small
// primitives in ui.mjs and the metadata in keys.mjs.

import { h, makeOverlay, wireClose, dlgLabel, selectInput, keycodePicker } from './ui.mjs'
import { BEHAVIORS, labelFor, kind, layerLabel } from './keys.mjs'
import { rawFor } from './keymap.mjs'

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

/* Fill a `.preview-cap` element to mirror a binding, Shift legend included. */
function fillCap(cap, b, nameFn) {
  cap.replaceChildren()
  const k = kind(b)
  cap.className = 'preview-cap' + (k === 'key' ? '' : ' ' + k)
  const { main, shift } = labelFor(b, nameFn)
  if (shift) cap.appendChild(h('span', { class: 'key-shift', text: shift }))
  cap.appendChild(h('span', { class: 'key-main', text: main || '—' }))
}

const footer = errorEl =>
  h('div', { class: 'dlg-foot' },
    errorEl,
    h('div', { class: 'row' },
      h('button', { id: 'ed-cancel', type: 'button', text: 'Cancel' }),
      h('button', { id: 'ed-apply', type: 'button', class: 'primary', text: 'Apply' })))

const btOptions = [
  ['BT_SEL 0', 'Profile 1'], ['BT_SEL 1', 'Profile 2'], ['BT_SEL 2', 'Profile 3'],
  ['BT_SEL 3', 'Profile 4'], ['BT_SEL 4', 'Profile 5'], ['BT_CLR', 'Clear current'],
]

/* ------------------------------------------------------------------ key editor */

export function openKeyEditor({ title, subtitle, binding, layers, onApply }) {
  const nameFn = n => layerLabel(layers[n], n)
  const current = { behavior: binding.behavior, params: [...binding.params], raw: rawFor(binding) }

  const pvCap = h('div', { class: 'preview-cap', id: 'pv-cap' })
  const pvBeh = h('div', { class: 'preview-beh' })
  const pvRaw = h('code', { class: 'preview-raw' })
  const pills = h('div', { class: 'beh-pills' })
  const paramsArea = h('div', { id: 'params-area' })
  const errorEl = h('div', { class: 'dlg-error', hidden: true })

  const dialog = h('div', { class: 'dialog dialog-edit', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'dlg-head' },
      h('h3', { text: title }),
      h('span', { class: 'dlg-sub', text: subtitle })),
    h('div', { class: 'preview' },
      pvCap,
      h('div', { class: 'preview-meta' }, pvBeh, pvRaw)),
    h('div', { class: 'dlg-label-row' },
      h('span', { class: 'dlg-label', text: 'Behavior' }),
      h('span', { class: 'dlg-hint', text: '?', tip: 'What this key does when pressed or held. Hover each option for details.' })),
    pills,
    paramsArea,
    footer(errorEl))

  const overlay = makeOverlay(dialog)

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

  const layerOptions = () => layers.map((L, i) => [String(i), `${i} · ${layerLabel(L, i)}`])

  const buildParams = def => {
    paramsArea.replaceChildren()
    if (def.params === 'keycode') {
      paramsArea.appendChild(keycodePicker(current.params[0] || '', v => {
        current.params = [v]
        updatePreview()
      }).node)
    } else if (def.params === 'layer') {
      paramsArea.appendChild(dlgLabel('Layer', 'The layer this key switches to while held.'))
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
      paramsArea.appendChild(keycodePicker(current.params[1] || '', v => {
        current.params = [current.params[0] || '1', v]
        updatePreview()
      }).node)
    } else if (def.params === 'bt') {
      paramsArea.appendChild(dlgLabel('Profile', 'Which paired device slot to switch to, or clear the current one.'))
      paramsArea.appendChild(selectInput(btOptions, current.params.join(' ') || 'BT_SEL 0', v => {
        current.params = v.split(' ')
        updatePreview()
      }))
    } else if (def.params === 'power') {
      paramsArea.appendChild(dlgLabel('Action', 'Turn external power on, off, or toggle it.'))
      paramsArea.appendChild(selectInput([['EP_ON', 'On'], ['EP_OFF', 'Off'], ['EP_TOG', 'Toggle']],
        current.params[0] || 'EP_ON', v => {
          current.params = [v]
          updatePreview()
        }))
    } else if (def.params === 'raw') {
      paramsArea.appendChild(dlgLabel('Binding', 'A full ZMK binding, e.g. &mt LSHFT A (mod-tap).'))
      const inp = h('input', { class: 'param-input', autocomplete: 'off', spellcheck: 'false', value: current.raw })
      inp.addEventListener('input', () => {
        current.raw = inp.value
        updatePreview()
      })
      paramsArea.appendChild(inp)
    }
  }

  const selectBehavior = (def, pill) => {
    pills.querySelectorAll('.beh-pill').forEach(p => p.classList.remove('selected'))
    pill.classList.add('selected')
    errorEl.hidden = true
    const prev = computeBinding()
    current.behavior = def.v
    if (def.params === 'raw') {
      current.raw = prev ? rawFor(prev) : ''
    } else {
      current.params = def.params === 'bt' ? ['BT_SEL', '0']
        : def.params === 'power' ? ['EP_ON']
        : def.params === 'layer' ? ['1']
        : def.params === 'layerKey' ? ['1', ''] : ['']
    }
    buildParams(def)
    updatePreview()
  }

  BEHAVIORS.forEach(def => {
    const pill = h('button', { type: 'button', class: 'beh-pill', tip: `${def.desc}. ${def.tip}` },
      h('span', { class: 'beh-pill-icon', text: def.icon }),
      h('span', { class: 'beh-pill-name', text: def.name }))
    pill.addEventListener('click', () => selectBehavior(def, pill))
    pills.appendChild(pill)
  })

  const known = BEHAVIORS.find(x => x.v === binding.behavior)
  const initDef = known || BEHAVIORS[BEHAVIORS.length - 1]
  if (!known) current.raw = rawFor(binding)
  buildParams(initDef)
  pills.children[BEHAVIORS.indexOf(initDef)].classList.add('selected')
  updatePreview()

  const apply = () => {
    const b = computeBinding()
    const err = validateBinding(b)
    if (err) return showError(errorEl, err)
    onApply(b)
    close()
  }

  const onKey = e => {
    if (e.key === 'Escape') close()
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') apply()
  }

  const close = wireClose(overlay, onKey)
  overlay.querySelector('#ed-cancel').addEventListener('click', close)
  overlay.querySelector('#ed-apply').addEventListener('click', apply)

  const first = paramsArea.querySelector('input, select')
  if (first) {
    first.focus()
    if (first.tagName === 'INPUT') first.select()
  }
}

/* ------------------------------------------------------------------ keycode editor */

// Used for the encoder: pick a single `&kp` keycode (CW or CCW direction).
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
      helpCard('Edit a key', 'Click any keycap to choose what it does. Every layer is shown at once, with an Add/Remove button on each layer.'),
      helpCard('Shift view', 'On the picker, each keycap shows its Shift symbol in the corner — e.g. <code>1</code> → <code>!</code>, <code>;</code> → <code>:</code>.'),
      helpCard('Encoder', 'Use the row under each layer to set the clockwise and counter-clockwise actions.'),
      helpCard('Settings', 'Toggle common ZMK options or edit the raw <code>.conf</code> directly.'),
      helpCard('Layers', 'Use <b>+ Add layer</b> to append a transparent layer and <b>✕</b> on a layer to remove it.'),
      helpCard('Save & undo', 'One Save writes all three files. <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> undo and redo.')),
    h('div', { class: 'row' },
      h('button', { id: 'help-close', class: 'primary', type: 'button', text: 'Got it' })))

  const overlay = makeOverlay(dialog)
  const close = wireClose(overlay, e => { if (e.key === 'Escape') close() })
  overlay.querySelector('#help-close').addEventListener('click', close)
}
