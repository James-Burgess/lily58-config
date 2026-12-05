// ZMK-specific UI components. The generic toolkit (h, tooltips, overlays,
// selects, help) lives in /shared/ui.mjs and is re-exported here.

import { h, dlgLabel, selectInput } from '/shared/ui.mjs'
import { keycapLabel, KEYCODE_GROUPS, MODIFIER_KEYCODES } from './keys.mjs'

export { h, initTooltips, makeOverlay, wireClose, dlgLabel, selectInput } from '/shared/ui.mjs'

/* ------------------------------------------------------------------ keycode picker */

/* Search field + a full keycap grid. Every keycap shows its main symbol with
 * its Shift symbol in the corner (optional), plus the raw ZMK code underneath,
 * so the "shift view" and the exact identifier are both always visible.
 *
 * `opts.filter` may be a list of group names to restrict the grid (the mouse
 * behaviors only accept their own code groups), or `opts.codes` an explicit
 * code list. */
export function keycodePicker(initial, onChange, opts = {}) {
  const wrap = h('div', { class: 'kc' },
    dlgLabel('Keycode', 'Type to search, or tap a keycap. The corner symbol is what Shift produces; the key itself types its main symbol.'))

  const inp = h('input', {
    class: 'param-input',
    autocomplete: 'off',
    spellcheck: 'false',
    list: 'keycodes',
    placeholder: 'Search or type a keycode…',
    value: initial || '',
  })
  wrap.appendChild(inp)

  const shiftToggle = h('label', { class: 'shift-toggle' },
    h('input', { type: 'checkbox', checked: true }),
    h('span', { text: 'Show Shift legend' }))
  wrap.appendChild(shiftToggle)

  const hint = h('div', { class: 'shift-hint' })
  wrap.appendChild(hint)

  const grid = h('div', { class: 'keycaps' })
  wrap.appendChild(grid)

  let selected = initial || ''
  let query = '' // separate from `selected`; only drives filtering
  let showShift = true

  shiftToggle.querySelector('input').addEventListener('change', e => {
    showShift = e.target.checked
    renderCaps()
  })

  const groups = opts.filter
    ? KEYCODE_GROUPS.filter(g => opts.filter.includes(g.name))
    : opts.codes
      ? [{ name: '', hint: '', codes: opts.codes }]
      : KEYCODE_GROUPS

  const syncHint = () => {
    const s = keycapLabel(selected).shift
    hint.textContent = s ? `Shift + ${selected} = “${s}”` : ''
    hint.hidden = !s
  }

  const renderCaps = () => {
    grid.replaceChildren()
    const q = query.toLowerCase()
    const match = (code, main, shift) =>
      !q || code.toLowerCase().includes(q) || main.toLowerCase().includes(q) || shift.toLowerCase().includes(q)

    let shown = 0
    for (const group of groups) {
      const row = h('div', { class: 'keycap-row' })
      for (const code of group.codes) {
        const { main, shift } = keycapLabel(code)
        if (!match(code, main, shift)) continue
        shown++
        row.appendChild(h('button', {
          type: 'button',
          class: 'keycap' + (code === selected ? ' selected' : ''),
          tip: `${code} — press “${main}”${shift ? ` · Shift “${shift}”` : ''}`,
          onclick: () => pick(code),
        },
          shift && showShift ? h('span', { class: 'keycap-shift', text: shift }) : null,
          h('span', { class: 'keycap-main', text: main }),
          h('span', { class: 'keycap-code', text: code })))
      }
      if (row.childElementCount) {
        grid.appendChild(h('div', { class: 'keycap-group' },
          group.name ? h('span', { class: 'keycap-label', text: group.name }) : null,
          group.hint ? h('p', { class: 'keycap-hint', text: group.hint }) : null,
          row))
      }
    }
    if (!shown) grid.appendChild(h('div', { class: 'keycap-empty', text: 'No matching keys' }))
  }

  const pick = code => {
    inp.value = code
    query = ''
    selected = code
    syncHint()
    onChange(code)
    renderCaps()
  }

  inp.addEventListener('input', () => {
    query = inp.value.trim()
    selected = query
    syncHint()
    onChange(selected)
    renderCaps()
  })

  syncHint()
  renderCaps()

  return {
    node: wrap,
    input: inp,
    get value() { return selected },
    setValue(v) { inp.value = v; selected = v; query = ''; syncHint(); renderCaps() },
    focus() { inp.focus() },
    pick,
  }
}

/* A compact dropdown of the eight modifiers, for &sk / &mt first argument. */
const MOD_NAMES = { LSHFT: 'Left Shift', RSHFT: 'Right Shift', LCTRL: 'Left Ctrl', RCTRL: 'Right Ctrl', LALT: 'Left Alt', RALT: 'Right Alt', LGUI: 'Left Gui', RGUI: 'Right Gui' }
export function modifierSelect(value, onChange) {
  return selectInput(MODIFIER_KEYCODES.map(m => [m, MOD_NAMES[m] || m]), value, onChange)
}
