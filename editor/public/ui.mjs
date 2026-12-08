// ZMK-specific UI components. The generic toolkit (h, tooltips, overlays,
// selects, help) lives in /shared/ui.mjs and is re-exported here.

import { h, dlgLabel, selectInput } from '/shared/ui.mjs'
import { keycapLabel, KEYCODE_GROUPS, MODIFIER_KEYCODES } from './keys.mjs'

export { h, initTooltips, makeOverlay, wireClose, dlgLabel, selectInput } from '/shared/ui.mjs'

/* ------------------------------------------------------------------ keycode picker */

/* Search field, a row of group chips, and the keycaps of the chosen group.
 * Typing in the search box searches every group at once. Every keycap shows
 * its main symbol, its Shift symbol in the corner and the raw ZMK code.
 *
 * `onChange(code, source)` — source is 'pick' for a keycap click (apply it)
 * or 'type' for text in the field (apply on Enter).
 *
 * `opts.filter` restricts the groups (the mouse behaviors only accept their
 * own code groups), or `opts.codes` gives an explicit code list. */
export function keycodePicker(initial, onChange, opts = {}) {
  const wrap = h('div', { class: 'kc' })

  const inp = h('input', {
    class: 'param-input',
    autocomplete: 'off',
    spellcheck: 'false',
    list: 'keycodes',
    placeholder: 'Search or type a keycode…',
    value: initial || '',
  })
  wrap.appendChild(inp)

  const groups = opts.filter
    ? KEYCODE_GROUPS.filter(g => opts.filter.includes(g.name))
    : opts.codes
      ? [{ name: '', hint: '', codes: opts.codes }]
      : KEYCODE_GROUPS

  const chipRow = h('div', { class: 'kc-groups' })
  const hint = h('div', { class: 'shift-hint' })
  const grid = h('div', { class: 'keycaps' })
  if (groups.length > 1) wrap.appendChild(chipRow)
  wrap.append(hint, grid)

  let selected = initial || ''
  let query = '' // only drives search; separate from `selected`
  let active = (groups.find(g => g.codes.includes(selected)) || groups[0]).name

  const syncHint = () => {
    const s = keycapLabel(selected).shift
    hint.textContent = s ? `Shift + ${selected} = “${s}”` : ''
    hint.hidden = !s
  }

  const renderChips = () => {
    chipRow.replaceChildren()
    for (const g of groups) {
      const b = h('button', {
        type: 'button',
        class: 'kc-chip' + (!query && g.name === active ? ' active' : ''),
        text: g.name,
        tip: g.hint,
      })
      b.addEventListener('click', () => {
        active = g.name
        query = ''
        inp.value = selected
        renderChips()
        renderCaps()
      })
      chipRow.appendChild(b)
    }
  }

  const renderCaps = () => {
    grid.replaceChildren()
    const q = query.toLowerCase()
    const match = (code, main, shift) =>
      code.toLowerCase().includes(q) || main.toLowerCase().includes(q) || shift.toLowerCase().includes(q)

    const shown = q ? groups : groups.filter(g => g.name === active)
    let count = 0
    const row = h('div', { class: 'keycap-row' })
    for (const group of shown) {
      for (const code of group.codes) {
        const { main, shift } = keycapLabel(code)
        if (q && !match(code, main, shift)) continue
        count++
        row.appendChild(h('button', {
          type: 'button',
          class: 'keycap' + (code === selected ? ' selected' : ''),
          tip: `${code} — press “${main}”${shift ? ` · Shift “${shift}”` : ''}`,
          onclick: () => pick(code),
        },
          shift ? h('span', { class: 'keycap-shift', text: shift }) : null,
          h('span', { class: 'keycap-main', text: main }),
          h('span', { class: 'keycap-code', text: code })))
      }
    }
    if (count) grid.appendChild(row)
    else grid.appendChild(h('div', { class: 'keycap-empty', text: 'No matching keys' }))
  }

  const pick = code => {
    inp.value = code
    query = ''
    selected = code
    syncHint()
    onChange(code, 'pick')
    renderChips()
    renderCaps()
  }

  inp.addEventListener('input', () => {
    query = inp.value.trim()
    selected = query
    syncHint()
    onChange(selected, 'type')
    renderChips()
    renderCaps()
  })

  syncHint()
  renderChips()
  renderCaps()

  return {
    node: wrap,
    input: inp,
    get value() { return selected },
    setValue(v) { inp.value = v; selected = v; query = ''; syncHint(); renderChips(); renderCaps() },
    focus() { inp.focus() },
    pick,
  }
}

/* A compact dropdown of the eight modifiers, for &sk / &mt first argument. */
const MOD_NAMES = { LSHFT: 'Left Shift', RSHFT: 'Right Shift', LCTRL: 'Left Ctrl', RCTRL: 'Right Ctrl', LALT: 'Left Alt', RALT: 'Right Alt', LGUI: 'Left Gui', RGUI: 'Right Gui' }
export function modifierSelect(value, onChange) {
  return selectInput(MODIFIER_KEYCODES.map(m => [m, MOD_NAMES[m] || m]), value, onChange)
}
