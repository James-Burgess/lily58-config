// Small DOM toolkit + reusable UI components. Zero dependencies.
//
// `h()` is the only DOM-building primitive; every component below is expressed
// in terms of it so the markup and the wiring live in one place.

import { keycapLabel, KEYCODE_GROUPS, MODIFIER_KEYCODES } from './keys.mjs'

/* ------------------------------------------------------------------ h() */

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k === 'text') el.textContent = v
    else if (k === 'html') el.innerHTML = v
    else if (k === 'tip') el.dataset.tip = v
    else if (k === 'dataset') Object.assign(el.dataset, v)
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v)
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v)
    else if (v === true) el.setAttribute(k, '')
    else el.setAttribute(k, v)
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)))
  }
  return el
}

/* ------------------------------------------------------------------ tooltips */

// One floating tooltip for anything carrying a `data-tip` attribute.
export function initTooltips() {
  const tip = h('div', { class: 'tip' })
  document.body.appendChild(tip)

  const hide = () => tip.classList.remove('show')
  const position = (x, y) => {
    const pad = 8
    const r = tip.getBoundingClientRect()
    let px = x + 14
    let py = y + 16
    if (px + r.width > window.innerWidth - pad) px = x - r.width - 14
    if (py + r.height > window.innerHeight - pad) py = y - r.height - 14
    tip.style.left = px + 'px'
    tip.style.top = py + 'px'
  }

  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]')
    if (!el) return hide()
    tip.textContent = el.dataset.tip
    tip.classList.add('show')
    position(e.clientX, e.clientY)
  })
  document.addEventListener('mousemove', e => {
    if (tip.classList.contains('show')) position(e.clientX, e.clientY)
  })
  document.addEventListener('click', hide)
}

/* ------------------------------------------------------------------ overlays */

export function makeOverlay(node) {
  const overlay = h('div', { class: 'overlay' }, node)
  document.body.appendChild(overlay)
  return overlay
}

// Closes on overlay click or Escape; returns a `close` function.
export function wireClose(overlay, onKey) {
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

/* ------------------------------------------------------------------ small bits */

export function dlgLabel(text, tip) {
  return h('div', { class: 'dlg-label-row' },
    h('span', { class: 'dlg-label', text }),
    tip ? h('span', { class: 'dlg-hint', text: '?', tip }) : null)
}

export function selectInput(options, value, onChange, className = 'param-input') {
  const sel = h('select', { class: className },
    ...options.map(([val, label]) => h('option', { value: val, text: label })))
  sel.value = value
  sel.addEventListener('change', () => onChange(sel.value))
  return sel
}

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
