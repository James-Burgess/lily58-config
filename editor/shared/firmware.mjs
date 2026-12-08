// firmware.mjs — the Build / Flash panel shared by every editor. Zero dependencies.
//
//   import { mountFirmware } from '/shared/firmware.mjs'
//   mountFirmware(element, { slug: 'lily58-v2' })
//
// The panel reads /api/firmware for what is built and whether it is stale,
// starts jobs with /api/build and /api/flash, and follows their progress over
// server-sent events (/api/jobs/<id>/events). Each event is one step of the
// walkthrough — "double-tap RESET", "found the drive", "flashed" — so the
// terminal and this panel always tell the same story.

const TERMINAL = new Set(['done', 'error', 'cancelled'])

// Which physical half a key belongs to, by KeyboardEvent.code — used by the
// key test to tell "the left half answers" from "the right half answers".
const LEFT_HALF = /^(Key[QWERTASDFGZXCVB]|Digit[1-5]|Escape|Tab|CapsLock|ShiftLeft|ControlLeft|AltLeft|MetaLeft)$/
const RIGHT_HALF = /^(Key[YUIOPHJKLNM]|Digit[6-9]|Digit0|Enter|Quote|Semicolon|Comma|Period|Slash|Minus|Equal|Bracket.*|Backslash|ShiftRight|ControlRight|AltRight|MetaRight)$/

const CHECKS = [
  { id: 'letters', label: 'Letters arrive', test: e => e.key.length === 1 },
  { id: 'left', label: 'The left half answers', test: e => LEFT_HALF.test(e.code) },
  { id: 'right', label: 'The right half answers (through the other half)', test: e => RIGHT_HALF.test(e.code) },
]

const METHOD_LABEL = { uf2: 'UF2 drive', dfu: 'DFU', caterina: 'Caterina' }

export async function mountFirmware(root, { slug }) {
  const api = (path, params = {}) => `${path}?${new URLSearchParams({ config: slug, ...params })}`

  const state = {
    fw: null,            // last /api/firmware answer
    job: null,           // job currently being followed
    source: null,        // its EventSource
    progress: {},        // target id -> { state, detail, message, deadline }
    done: new Set(),     // targets flashed since the panel opened
  }

  /* ---------------------------------------------------------------- shell */
  const $ = sel => root.querySelector(sel)
  root.classList.add('fw')
  root.innerHTML = `
    <section class="fw-card">
      <div class="fw-head">
        <div class="fw-lead">
          <div class="fw-title">Firmware <span class="fw-badge" data-el="badge"></span></div>
          <div class="fw-meta" data-el="meta"></div>
        </div>
        <div class="fw-actions">
          <button type="button" class="fw-btn primary" data-el="build">Build firmware</button>
          <button type="button" class="fw-btn primary" data-el="flash-all">Flash keyboard</button>
          <button type="button" class="fw-btn danger" data-el="cancel" hidden>Cancel</button>
        </div>
      </div>
      <div class="fw-notice" data-el="notice" hidden></div>
      <div class="fw-phase" data-el="phase" hidden></div>
      <pre class="fw-log" data-el="log" hidden></pre>
    </section>

    <section class="fw-card">
      <div class="fw-title">Flash</div>
      <p class="fw-hint">Each half is flashed on its own. The panel watches for the board and moves on the moment it appears.</p>
      <div class="fw-targets" data-el="targets"></div>
      <details class="fw-recovery" data-el="recovery" hidden>
        <summary>Recovery</summary>
        <p class="fw-hint">Only if the halves stop talking: this wipes saved Bluetooth pairings and settings. Flash the normal firmware to both halves again afterwards, then re-pair.</p>
        <div class="fw-targets" data-el="recovery-targets"></div>
      </details>
    </section>

    <section class="fw-card" data-el="test" hidden>
      <div class="fw-title">Key test</div>
      <p class="fw-hint">Click the box and type on the keyboard. Each check lights up on its own.</p>
      <input class="fw-test-input" data-el="test-input" placeholder="type here…" autocomplete="off" spellcheck="false" />
      <ul class="fw-checks" data-el="checks"></ul>
    </section>`

  const els = {}
  for (const node of root.querySelectorAll('[data-el]')) els[node.dataset.el] = node
  const logLines = []

  /* -------------------------------------------------------------- helpers */
  const post = async (path, body) => {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.detail || data.error || `${res.status} ${res.statusText}`)
    return data
  }

  const notice = (message, kind = 'warn') => {
    if (!message) return hideNotice()
    els.notice.textContent = message
    els.notice.className = `fw-notice ${kind}`
    els.notice.hidden = false
  }
  const hideNotice = () => { els.notice.hidden = true }

  const addLog = line => {
    logLines.push(line)
    if (logLines.length > 3000) logLines.splice(0, logLines.length - 3000)
    els.log.textContent = logLines.join('\n')
    els.log.hidden = false
    els.log.scrollTop = els.log.scrollHeight
  }

  const when = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

  /* ---------------------------------------------------------------- status */
  async function refresh() {
    state.fw = await fetch(api('/api/firmware')).then(r => r.json())
    renderStatus()
    renderTargets()
  }

  function renderStatus() {
    const fw = state.fw
    const busy = !!state.job
    const badge = els.badge
    let kind, text
    if (!fw.built) { kind = 'off'; text = 'Not built' }
    else if (fw.stale) { kind = 'warn'; text = 'Out of date' }
    else if (!fw.ready) { kind = 'warn'; text = 'Incomplete' }
    else { kind = 'ok'; text = 'Up to date' }
    badge.className = `fw-badge ${kind}`
    badge.textContent = text

    const files = fw.artifacts.map(a => `${a.name}${a.size ? '' : ' (missing)'}`).join(' · ')
    els.meta.textContent = fw.built
      ? `Built ${when(fw.built_at)} from ${fw.variant}${fw.stale ? ' — the config changed since' : ''} · ${files}`
      : `No firmware for ${fw.variant} yet · ${files}`

    const missing = Object.entries(fw.tools).filter(([, ok]) => !ok).map(([name]) => name)
    if (missing.length && !busy) notice(`Missing ${missing.join(', ')} — install it with Homebrew.`, 'warn')
    else if (!busy) hideNotice()

    const canFlash = fw.built && fw.ready && !fw.stale
    els.build.disabled = busy
    els['flash-all'].disabled = busy || !canFlash
    els['flash-all'].title = fw.stale ? 'The config changed since the last build — build first' : ''
    els.cancel.hidden = !busy
  }

  /* --------------------------------------------------------------- targets */
  function renderTargets() {
    const targets = state.fw.targets
    els.targets.replaceChildren(...targets.filter(t => !t.optional).map(row))
    const recovery = targets.filter(t => t.optional)
    els.recovery.hidden = !recovery.length
    els['recovery-targets'].replaceChildren(...recovery.map(row))
    for (const id of Object.keys(state.progress)) paintTarget(id)
  }

  function row(target) {
    const node = document.createElement('div')
    node.className = 'fw-target'
    node.dataset.target = target.id
    node.innerHTML = `
      <span class="fw-dot"></span>
      <div class="fw-target-body">
        <div class="fw-target-name">${target.label} <span class="fw-method">${METHOD_LABEL[target.method] || target.method}</span></div>
        <div class="fw-target-note">${target.instruction}</div>
        <div class="fw-target-status" hidden></div>
      </div>
      <button type="button" class="fw-btn" data-el="flash-one">Flash</button>`
    node.querySelector('[data-el="flash-one"]').addEventListener('click', () => start('flash', [target.id]))
    return node
  }

  function targetNode(id) {
    return root.querySelector(`.fw-target[data-target="${id}"]`)
  }

  function setProgress(id, patch) {
    state.progress[id] = { state: 'idle', ...(state.progress[id] || {}), ...patch }
    paintTarget(id)
  }

  function paintTarget(id) {
    const node = targetNode(id)
    if (!node) return
    const p = state.progress[id] || { state: 'idle' }
    const status = node.querySelector('.fw-target-status')
    node.dataset.state = p.state
    node.querySelector('[data-el="flash-one"]').disabled = !!state.job
    status.hidden = p.state === 'idle'
    status.className = `fw-target-status ${p.state}`
    if (p.state === 'waiting') status.textContent = `Waiting for the board… ${Math.max(0, Math.ceil((p.deadline - Date.now()) / 1000))}s`
    else if (p.state === 'done') status.textContent = `✓ ${p.message || 'Flashed'}`
    else if (p.state === 'timeout') status.textContent = `✗ No board appeared. ${p.message || ''}`
    else if (p.state === 'failed') status.textContent = `✗ ${p.message || 'Failed'}`
    else status.textContent = p.detail || p.message || ''
  }

  // Countdowns on every target that is waiting.
  setInterval(() => {
    for (const [id, p] of Object.entries(state.progress)) if (p.state === 'waiting') paintTarget(id)
  }, 250)

  /* ------------------------------------------------------------------ jobs */
  async function start(kind, targets = []) {
    hideNotice()
    const body = { config: slug }
    if (kind === 'build' && targets.length) body.targets = targets
    if (kind === 'flash') body.targets = targets
    try {
      const data = await post(`/api/${kind}`, body)
      if (kind === 'flash') for (const id of targets) setProgress(id, { state: 'idle', message: '', detail: '' })
      follow(data.job)
    } catch (err) {
      notice(err.message, 'error')
    }
  }

  function follow(job) {
    state.job = job
    els.phase.hidden = false
    els.phase.textContent = job.title + '…'
    renderStatus()
    renderTargets()
    if (state.source) state.source.close()
    state.source = new EventSource(`/api/jobs/${job.id}/events`)
    state.source.onmessage = e => handle(JSON.parse(e.data))
    state.source.onerror = () => { if (!TERMINAL.has(state.lastType)) notice('Lost the connection to the server.', 'error'); finish() }
  }

  function handle(ev) {
    state.lastType = ev.type
    const id = ev.target
    switch (ev.type) {
      case 'command': addLog('$ ' + ev.cmd); break
      case 'output': addLog(ev.line); break
      case 'step':
        els.phase.textContent = ev.title + (ev.hint ? ` — ${ev.hint}` : '…')
        if (id) setProgress(id, { state: 'working', message: '' })
        break
      case 'wait':
        setProgress(id, { state: 'waiting', deadline: ev.ts * 1000 + ev.timeout * 1000, detail: ev.instruction })
        break
      case 'detected': setProgress(id, { state: 'detected', detail: `Found ${ev.detail} — writing…` }); break
      case 'ok': setProgress(id, { state: 'done', message: ev.message }); if (id) state.done.add(id); break
      case 'info': addLog(ev.message); break
      case 'warn': addLog('! ' + ev.message); break
      case 'timeout': setProgress(id, { state: 'timeout', message: ev.hint }); break
      case 'error': notice(ev.message, 'error'); break
      case 'done':
        if (ev.type === 'done' && state.job?.kind === 'flash' && ev.targets?.length) {
          state.done = new Set([...state.done, ...ev.targets])
        }
        addLog(`✓ ${ev.message}`)
        break
      case 'cancelled': addLog('Cancelled'); break
    }
    if (TERMINAL.has(ev.type)) {
      if (ev.type === 'done' && ev.type !== 'error') els.phase.textContent = ev.message || 'Done'
      finish()
    }
  }

  function finish() {
    state.source?.close()
    state.source = null
    state.job = null
    els.phase.hidden = true
    if (state.done.size) {
      els.test.hidden = false
      els.checks.replaceChildren(...CHECKS.map(c => {
        const li = document.createElement('li')
        li.dataset.check = c.id
        li.textContent = c.label
        return li
      }))
      els['test-input'].value = ''
      els['test-input'].focus()
    }
    refresh().catch(err => notice(err.message, 'error'))
  }

  // If a job was already running when the page opened (a reload mid-flash),
  // pick it up again — the stream replays everything that happened so far.
  async function reattach() {
    const job = await fetch('/api/jobs/current').then(r => r.json())
    if (job) follow(job)
  }

  /* -------------------------------------------------------------- key test */
  els['test-input'].addEventListener('keydown', e => {
    for (const c of CHECKS) {
      if (!c.test(e)) continue
      const li = root.querySelector(`[data-check="${c.id}"]`)
      if (li) li.classList.add('ok')
    }
  })
  els.build.addEventListener('click', () => start('build'))
  els['flash-all'].addEventListener('click', () => start('flash'))
  els.cancel.addEventListener('click', () => state.job && post(`/api/jobs/${state.job.id}/cancel`, {}).catch(err => notice(err.message, 'error')))

  /* ---------------------------------------------------------------- start */
  document.addEventListener('keys:saved', () => refresh().catch(err => notice(err.message, 'error')))
  await refresh().catch(err => notice(err.message, 'error'))
  await reattach()

  return { refresh }
}
