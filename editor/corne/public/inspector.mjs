// inspector.mjs — the Corne key editor. It renders into the same inspector
// panel, with the same chrome and classes, as the Lily58 editor; only the
// QMK keycode model differs.

import { h, selectInput, dlgLabel } from '/shared/ui.mjs'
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

export function openKeyEditor({ title, subtitle, current, layerNames, panel, onApply, onClose }) {
  const st = parse(current, layerNames)
  let closed = false

  const value = () => {
    if (!st.fn) return st.key.trim()
    if (st.fn === 'LT') return `LT(${st.layer}, ${st.key.trim() || 'KC_TRNS'})`
    return `${st.fn}(_${layerNames[st.layer]})`
  }

  panel.replaceChildren()
  panel.hidden = false

  /* ---- chrome ---- */
  const head = h('div', { class: 'insp-head' },
    h('div', { class: 'insp-title' }, h('h3', { text: title }), h('span', { class: 'insp-sub', text: subtitle })),
    h('button', { type: 'button', class: 'insp-close', text: '✕', title: 'Close (Esc)', 'aria-label': 'Close' }))

  const pvCap = h('div', { class: 'preview-cap' })
  const pvBeh = h('div', { class: 'preview-beh' })
  const pvRaw = h('code', { class: 'preview-raw' })
  const preview = h('div', { class: 'insp-preview' }, pvCap, h('div', { class: 'preview-meta' }, pvBeh, pvRaw))

  const modeList = h('div', { class: 'beh-list' })
  const paramsArea = h('div', { id: 'params-area' })
  const paramTip = h('div', { class: 'param-tip' })
  const errorEl = h('div', { class: 'dlg-error', hidden: true })
  const footer = h('div', { class: 'insp-foot' }, errorEl,
    h('div', { class: 'row' },
      h('button', { id: 'ed-cancel', type: 'button', text: 'Cancel' }),
      h('button', { id: 'ed-apply', type: 'button', class: 'primary', text: 'Apply' })))

  panel.append(head, preview,
    h('div', { class: 'dlg-label-row' }, h('span', { class: 'dlg-label', text: 'Behavior' })),
    modeList, h('div', { class: 'params-head', text: 'Parameters' }), paramTip, paramsArea, footer)

  /* ---- preview ---- */
  const updatePreview = () => {
    const v = value()
    const { kind, main, shift } = view(v || 'KC_NO')
    pvCap.className = 'preview-cap' + (kind === 'key' ? '' : ' ' + kind)
    pvCap.replaceChildren(
      ...(shift ? [h('span', { class: 'key-shift', text: shift })] : []),
      h('span', { class: 'key-main', text: main || '—' }))
    pvBeh.textContent = st.fn ? LAYER_FUNCS.find(f => f.id === st.fn).label : 'Key'
    pvRaw.textContent = v || '—'
  }

  /* ---- behaviour cards ---- */
  const modes = [
    { fn: null, icon: '⌨', name: 'Key', desc: 'Type a key', tip: 'A plain keycode, or any raw QMK expression.' },
    ...LAYER_FUNCS.map(f => ({ fn: f.id, icon: '▤', name: f.id, desc: f.label, tip: f.hint })),
  ]
  const selectMode = mode => {
    st.fn = mode.fn
    if (mode.fn === 'LT' && !st.key) st.key = ''
    modeList.querySelectorAll('.beh-card').forEach(c => c.classList.toggle('selected', c.dataset.v === String(mode.fn)))
    errorEl.hidden = true
    paramTip.textContent = mode.tip
    buildParams()
    updatePreview()
  }
  const groupCards = (label, list) => h('div', { class: 'beh-group' },
    h('span', { class: 'beh-group-label', text: label }),
    ...list.map(mode => {
      const card = h('button', {
        type: 'button',
        class: 'beh-card' + (mode.fn === st.fn ? ' selected' : ''),
        dataset: { v: String(mode.fn) },
        tip: mode.tip,
      },
        h('span', { class: 'beh-card-icon', text: mode.icon }),
        h('span', { class: 'beh-card-body' },
          h('span', { class: 'beh-card-name', text: mode.name }),
          h('span', { class: 'beh-card-desc', text: mode.desc })))
      card.addEventListener('click', () => selectMode(mode))
      return card
    }))
  modeList.append(groupCards('Keys', modes.slice(0, 1)), groupCards('Layers', modes.slice(1)))

  /* ---- parameters ---- */
  const keyPicker = () => {
    const wrap = h('div', { class: 'kc' }, dlgLabel(st.fn === 'LT' ? 'Tap key' : 'Keycode',
      'Type to search, or tap a keycap. Any raw QMK expression is accepted.'))
    const inp = h('input', {
      class: 'param-input', autocomplete: 'off', spellcheck: 'false',
      placeholder: 'Search or type a keycode…', value: st.key,
    })
    const grid = h('div', { class: 'keycaps' })
    wrap.append(inp, grid)

    let query = ''
    const render = () => {
      grid.replaceChildren()
      const q = query.toLowerCase()
      const groups = new Map()
      for (const c of CANDIDATES) {
        const i = info(c.id)
        if (q && !`${c.id} ${i.label} ${i.sub || ''} ${c.group}`.toLowerCase().includes(q)) continue
        if (!groups.has(c.group)) groups.set(c.group, [])
        groups.get(c.group).push(c)
      }
      if (!groups.size) return grid.appendChild(h('div', { class: 'keycap-empty', text: 'No matching keys' }))
      for (const [group, items] of groups) {
        const row = h('div', { class: 'keycap-row' })
        for (const c of items) {
          const { main, shift } = view(c.id)
          const btn = h('button', { type: 'button', class: 'keycap' + (c.id === st.key ? ' selected' : ''), tip: c.id },
            shift && !c.id.startsWith('MO') ? h('span', { class: 'keycap-shift', text: shift }) : null,
            h('span', { class: 'keycap-main', text: main }),
            h('span', { class: 'keycap-code', text: c.id }))
          btn.addEventListener('click', () => {
            st.key = c.id
            inp.value = c.id
            query = ''
            updatePreview()
            render()
          })
          row.appendChild(btn)
        }
        grid.appendChild(h('div', { class: 'keycap-group' }, h('span', { class: 'keycap-label', text: group }), row))
      }
    }
    inp.addEventListener('input', () => {
      query = inp.value.trim()
      st.key = query
      updatePreview()
      render()
    })
    render()
    return wrap
  }

  const buildParams = () => {
    paramsArea.replaceChildren()
    if (st.fn) {
      paramsArea.appendChild(dlgLabel('Layer', 'The layer this key acts on.'))
      paramsArea.appendChild(selectInput(
        layerNames.map((n, i) => [String(i), `${i} · ${n}`]), String(st.layer),
        v => { st.layer = Number(v); updatePreview() }))
    }
    if (!st.fn || st.fn === 'LT') paramsArea.appendChild(keyPicker())
  }

  /* ---- actions ---- */
  const close = () => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKey)
    panel.replaceChildren()
    panel.hidden = true
    onClose?.()
  }
  const apply = () => {
    const v = value()
    if (!v) {
      errorEl.textContent = 'Enter a keycode.'
      errorEl.hidden = false
      return
    }
    onApply(v)
    close()
  }
  const onKey = e => {
    if (e.key === 'Escape') close()
    if (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT') apply()
  }

  head.querySelector('.insp-close').addEventListener('click', close)
  footer.querySelector('#ed-cancel').addEventListener('click', close)
  footer.querySelector('#ed-apply').addEventListener('click', apply)
  document.addEventListener('keydown', onKey)

  paramTip.textContent = modes.find(m => m.fn === st.fn).tip
  buildParams()
  updatePreview()
  paramsArea.querySelector('input')?.focus()
  return close
}
