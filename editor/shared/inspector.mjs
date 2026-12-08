// The key inspector frame shared by both editors: a compact header with a live
// preview, a row of tabs, and one scrolling body underneath. There is no
// Apply button — every choice is applied as soon as it is made, and the
// preview always shows what is currently bound.
//
//   const f = inspectorFrame({ title, subtitle, panel, tabs, tab, onTab, onClose })
//   f.body                 element the active tab renders into
//   f.preview(view, meta)  view = { kind, main, shift }, meta = { label, raw }
//   f.close()

import { h } from './ui.mjs'

export function inspectorFrame({ title, subtitle, panel, tabs, tab, onTab, onClose }) {
  let closed = false
  let active = tab || tabs[0].id

  panel.replaceChildren()
  panel.hidden = false

  const pvCap = h('div', { class: 'preview-cap' })
  const pvBeh = h('div', { class: 'preview-beh' })
  const pvRaw = h('code', { class: 'preview-raw' })
  const closeBtn = h('button', { type: 'button', class: 'insp-close', text: '✕', title: 'Close (Esc)', 'aria-label': 'Close' })

  const head = h('div', { class: 'insp-head' },
    pvCap,
    h('div', { class: 'insp-title' },
      h('h3', { text: title }),
      h('span', { class: 'insp-sub', text: subtitle }),
      h('div', { class: 'preview-meta' }, pvBeh, pvRaw)),
    closeBtn)

  const tabBar = h('div', { class: 'insp-tabs', role: 'tablist' })
  const body = h('div', { class: 'insp-body' })
  panel.append(head, tabBar, body)

  const renderTabs = () => {
    tabBar.replaceChildren(...tabs.map(t => {
      const b = h('button', {
        type: 'button',
        role: 'tab',
        class: 'insp-tab' + (t.id === active ? ' active' : ''),
        'aria-selected': String(t.id === active),
        text: t.label,
        tip: t.tip,
      })
      b.addEventListener('click', () => setTab(t.id))
      return b
    }))
  }

  const setTab = id => {
    active = id
    renderTabs()
    body.replaceChildren()
    onTab(id, body)
    body.scrollTop = 0
  }

  const onKey = e => {
    if (e.key === 'Escape') close()
  }

  const close = () => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKey)
    panel.replaceChildren()
    panel.hidden = true
    onClose?.()
  }

  closeBtn.addEventListener('click', close)
  document.addEventListener('keydown', onKey)
  setTab(active)

  return {
    body,
    setTab,
    close,
    get tab() { return active },
    preview({ kind, main, shift }, { label, raw }) {
      pvCap.className = 'preview-cap' + (!kind || kind === 'key' ? '' : ' ' + kind)
      pvCap.replaceChildren(
        ...(shift ? [h('span', { class: 'key-shift', text: shift })] : []),
        h('span', { class: 'key-main', text: main || '—' }))
      pvBeh.textContent = label || ''
      pvRaw.textContent = raw || '—'
    },
  }
}

// A row of single-choice pills. items: [{ id, label, icon?, tip? }]
export function pills(items, selected, onPick) {
  const row = h('div', { class: 'beh-pills', role: 'radiogroup' })
  for (const it of items) {
    const b = h('button', {
      type: 'button',
      role: 'radio',
      class: 'beh-pill' + (it.id === selected ? ' selected' : ''),
      'aria-checked': String(it.id === selected),
      tip: it.tip,
    },
      it.icon ? h('span', { class: 'beh-pill-icon', text: it.icon }) : null,
      h('span', { class: 'beh-pill-name', text: it.label }))
    b.addEventListener('click', () => {
      row.querySelectorAll('.beh-pill').forEach(p => {
        const on = p === b
        p.classList.toggle('selected', on)
        p.setAttribute('aria-checked', String(on))
      })
      onPick(it)
    })
    row.appendChild(b)
  }
  return row
}
