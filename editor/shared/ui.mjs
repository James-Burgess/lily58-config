// Small DOM toolkit shared by both editors. Zero dependencies.
//
// `h()` is the only DOM-building primitive; every component is expressed in
// terms of it so the markup and the wiring live in one place.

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

/* ------------------------------------------------------------------ help */

// `cards` is a list of [title, htmlBody].
export function openHelp(subtitle, cards) {
  const dialog = h('div', { class: 'dialog dialog-help', role: 'dialog', 'aria-modal': 'true' },
    h('div', { class: 'dlg-head' },
      h('h3', { text: 'How to use' }),
      h('span', { class: 'dlg-sub', text: subtitle })),
    h('div', { class: 'help-grid' },
      ...cards.map(([title, body]) => h('div', {}, h('b', { text: title }), h('p', { html: body })))),
    h('div', { class: 'row' },
      h('button', { id: 'help-close', class: 'primary', type: 'button', text: 'Got it' })))

  const overlay = makeOverlay(dialog)
  const close = wireClose(overlay, e => { if (e.key === 'Escape') close() })
  overlay.querySelector('#help-close').addEventListener('click', close)
}
