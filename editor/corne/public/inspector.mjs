// inspector.mjs — the Corne key editor. It renders into the same inspector
// panel, with the same chrome and classes, as the Lily58 editor; only the
// QMK keycode model differs. Every choice applies immediately.

import { h, dlgLabel } from '/shared/ui.mjs'
import { inspectorFrame, pills } from '/shared/inspector.mjs'
import { info, view, CANDIDATES, LAYER_FUNCS } from './keycodes.mjs'

const LAYER_RE = /^(MO|TG|TO|TT|OSL)\(_?(\w+)\)$/
const LT_RE = /^LT\((\d+),\s*(.+)\)$/

/** Split a keycode into the editor's two modes. */
function parse(id, layerNames) {
  let m = id.match(LAYER_RE)
  if (m && layerNames.includes(m[2])) return { fn: m[1], layer: layerNames.indexOf(m[2]), key: '' }
  m = id.match(LT_RE)
  if (m) return { fn: 'LT', layer: Number(m[1]), key: m[2] }
  return { fn: null, layer: 1, key: id }
}

const TABS = [
  { id: 'keys', label: 'Keys' },
  { id: 'layers', label: 'Layers' },
  { id: 'custom', label: 'Custom' },
]

const GROUPS = [...new Set(CANDIDATES.map(c => c.group))]

export function openKeyEditor({ title, subtitle, current, layerNames, panel, onApply, onClose }) {
  const st = parse(current, layerNames)
  let committed = current

  const value = () => {
    if (!st.fn) return st.key.trim()
    if (st.fn === 'LT') return `LT(${st.layer}, ${st.key.trim() || 'KC_TRNS'})`
    return `${st.fn}(_${layerNames[st.layer]})`
  }

  const refresh = () => {
    const { kind, main, shift } = view(committed)
    frame.preview({ kind, main, shift }, {
      label: LAYER_FUNCS.find(f => committed.startsWith(f.id + '('))?.label || 'Key',
      raw: committed,
    })
  }

  const commit = () => {
    const v = value()
    if (!v || v === committed) return
    committed = v
    onApply(v)
    refresh()
  }

  // Search field + group chips + keycaps. Clicking a keycap applies it.
  const keyPicker = (label) => {
    const wrap = h('div', { class: 'kc' }, dlgLabel(label, 'Type to search, or click a keycap. Any raw QMK expression is accepted.'))
    const inp = h('input', {
      class: 'param-input', autocomplete: 'off', spellcheck: 'false',
      placeholder: 'Search or type a keycode…', value: st.key,
    })
    const chipRow = h('div', { class: 'kc-groups' })
    const grid = h('div', { class: 'keycaps' })
    wrap.append(inp, chipRow, grid)

    let query = ''
    let active = CANDIDATES.find(c => c.id === st.key)?.group || GROUPS[1] || GROUPS[0]

    const renderChips = () => chipRow.replaceChildren(...GROUPS.map(g => {
      const b = h('button', { type: 'button', class: 'kc-chip' + (!query && g === active ? ' active' : ''), text: g.toLowerCase() })
      b.addEventListener('click', () => { active = g; query = ''; inp.value = st.key; renderChips(); renderCaps() })
      return b
    }))

    const renderCaps = () => {
      grid.replaceChildren()
      const q = query.toLowerCase()
      const row = h('div', { class: 'keycap-row' })
      for (const c of CANDIDATES) {
        const i = info(c.id)
        const hit = q ? `${c.id} ${i.label} ${i.sub || ''} ${c.group}`.toLowerCase().includes(q) : c.group === active
        if (!hit) continue
        const { main, shift } = view(c.id)
        const btn = h('button', { type: 'button', class: 'keycap' + (c.id === st.key ? ' selected' : ''), tip: c.id },
          shift ? h('span', { class: 'keycap-shift', text: shift }) : null,
          h('span', { class: 'keycap-main', text: main }),
          h('span', { class: 'keycap-code', text: c.id }))
        btn.addEventListener('click', () => {
          st.key = c.id
          inp.value = c.id
          query = ''
          commit()
          renderChips()
          renderCaps()
        })
        row.appendChild(btn)
      }
      grid.appendChild(row.childElementCount ? row : h('div', { class: 'keycap-empty', text: 'No matching keys' }))
    }
    inp.addEventListener('input', () => { query = inp.value.trim(); st.key = query; renderChips(); renderCaps() })
    inp.addEventListener('change', commit)
    renderChips()
    renderCaps()
    return wrap
  }

  const layerPills = () => pills(
    layerNames.map((n, i) => ({ id: String(i), label: `${i} · ${n.toLowerCase()}` })),
    String(st.layer), it => { st.layer = Number(it.id); commit() })

  const renderTab = (id, body) => {
    if (id === 'keys') {
      st.fn = null
      body.append(keyPicker('Keycode'))
    } else if (id === 'layers') {
      const fnPills = pills(
        LAYER_FUNCS.map(f => ({ id: f.id, label: f.id, tip: `${f.label} — ${f.hint}` })),
        st.fn, it => { st.fn = it.id; renderRest(); commit() })
      const rest = h('div', { id: 'params-area' })
      const renderRest = () => {
        rest.replaceChildren(
          dlgLabel('Layer', 'The layer this key acts on.'), layerPills(),
          ...(st.fn === 'LT' ? [keyPicker('Tap key')] : []))
      }
      body.append(fnPills, h('div', { class: 'param-tip', text: 'MO hold · TG toggle · TO switch · TT tap-toggle · OSL one-shot · LT hold for layer, tap for key.' }), rest)
      if (st.fn) renderRest()
    } else {
      st.fn = null
      const inp = h('input', { class: 'param-input', autocomplete: 'off', spellcheck: 'false', value: committed })
      inp.addEventListener('input', () => { st.key = inp.value })
      inp.addEventListener('change', commit)
      body.append(dlgLabel('Raw keycode', 'Any QMK expression, e.g. LSFT(KC_A). Applies on Enter.'), inp)
    }
  }

  const frame = inspectorFrame({
    title, subtitle, panel, tabs: TABS, onTab: renderTab, onClose,
    tab: st.fn ? 'layers' : CANDIDATES.some(c => c.id === current) ? 'keys' : 'custom',
  })
  refresh()
  return frame.close
}
