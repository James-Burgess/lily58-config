// Pure ZMK keymap parsing / serialization. No DOM, no dependencies.
//
// We only ever touch the `bindings = <...>;` and `sensor-bindings = <...>;`
// regions of each layer block. Everything else (includes, comments, the rest
// of the devicetree) is preserved byte-for-byte.

const BINDINGS_RE = /(?<![-\w])bindings\s*=\s*<([\s\S]*?)>\s*;/
const SENSOR_RE = /(?<![-\w])sensor-bindings\s*=\s*<([\s\S]*?)>\s*;/

function matchBrace(text, open) {
  let depth = 0
  let line = false
  let block = false
  for (let i = open; i < text.length; i++) {
    const ch = text[i]
    const nx = text[i + 1]
    if (line) {
      if (ch === '\n') line = false
      continue
    }
    if (block) {
      if (ch === '*' && nx === '/') {
        block = false
        i++
      }
      continue
    }
    if (ch === '/' && nx === '/') {
      line = true
      i++
      continue
    }
    if (ch === '/' && nx === '*') {
      block = true
      i++
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

// Split the text between < and > into bindings, preserving the whitespace
// that separates them so unchanged bindings keep their original layout.
export function parseBindingChunks(inner) {
  const chunks = inner.split(/(?=&)/)
  // `bindings = <\n &kp ...>` starts with whitespace, but `sensor-bindings =
  // <&inc_dec_kp ...>` starts directly with `&`; only treat a non-`&` first
  // chunk as leading whitespace.
  let leading = ''
  if (chunks.length && !chunks[0].startsWith('&')) leading = chunks.shift() ?? ''
  const bindings = []
  for (const chunk of chunks) {
    const trimmed = chunk.replace(/\s+$/, '')
    const trailing = chunk.slice(trimmed.length)
    const toks = trimmed.split(/\s+/).filter(Boolean)
    if (!toks.length) continue
    bindings.push({ behavior: toks[0], params: toks.slice(1), trailing })
  }
  return { leading, bindings }
}

// Absolute offsets of the text between < and > for a matched `prop = <...>;`.
function innerOffsets(bodyStart, m) {
  const lt = m[0].indexOf('<')
  const gt = m[0].lastIndexOf('>')
  return { innerStart: bodyStart + m.index + lt + 1, innerEnd: bodyStart + m.index + gt }
}

// Returns [{ name, innerStart, innerEnd, bindings, sensor }]
// where innerStart/innerEnd are absolute offsets of the text between < and >.
export function parseKeymap(text) {
  const layers = []
  const idRe = /([A-Za-z_][A-Za-z0-9_]*)\s*\{/g
  let m
  while ((m = idRe.exec(text))) {
    const open = m.index + m[0].length - 1
    const close = matchBrace(text, open)
    if (close < 0) continue
    const bodyStart = open + 1
    const body = text.slice(bodyStart, close)
    if (body.includes('{')) continue // not a leaf block (keymap, root, …)
    const bm = BINDINGS_RE.exec(body)
    if (!bm) continue

    const b = innerOffsets(bodyStart, bm)
    const layer = {
      name: m[1],
      innerStart: b.innerStart,
      innerEnd: b.innerEnd,
      bindings: parseBindingChunks(text.slice(b.innerStart, b.innerEnd)),
      sensor: null,
    }

    const sm = SENSOR_RE.exec(body)
    if (sm) {
      const s = innerOffsets(bodyStart, sm)
      layer.sensor = {
        innerStart: s.innerStart,
        innerEnd: s.innerEnd,
        bindings: parseBindingChunks(text.slice(s.innerStart, s.innerEnd)),
      }
    }

    layers.push(layer)
  }
  return layers
}

export function serializeBindings(chunk) {
  let out = chunk.leading
  for (const b of chunk.bindings) {
    out += b.behavior
    if (b.params.length) out += ' ' + b.params.join(' ')
    out += b.trailing
  }
  return out
}

// Splice each layer's bindings (and sensor-bindings) back into `text`.
// Indices come from parseKeymap(text).
export function serializeKeymap(text, layers) {
  const regions = []
  for (const L of layers) {
    regions.push({ start: L.innerStart, end: L.innerEnd, text: serializeBindings(L.bindings) })
    if (L.sensor) {
      regions.push({
        start: L.sensor.innerStart,
        end: L.sensor.innerEnd,
        text: serializeBindings(L.sensor.bindings),
      })
    }
  }
  regions.sort((a, b) => b.start - a.start)
  let out = text
  for (const r of regions) out = out.slice(0, r.start) + r.text + out.slice(r.end)
  return out
}

export function rawFor(b) {
  return b.behavior + (b.params.length ? ' ' + b.params.join(' ') : '')
}
