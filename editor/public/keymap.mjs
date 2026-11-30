// Pure ZMK keymap parsing / serialization. No DOM, no dependencies.
//
// We only ever touch the `bindings = <...>;` region of each layer block.
// Everything else (includes, comments, sensor-bindings, surrounding
// devicetree) is preserved byte-for-byte.

const BINDINGS_RE = /(?<![-\w])bindings\s*=\s*<([\s\S]*?)>\s*;/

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
  const leading = chunks.shift() ?? ''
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

// Returns [{ name, innerStart, innerEnd, bindings: { leading, bindings[] } }]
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
    const lt = bm[0].indexOf('<')
    const gt = bm[0].lastIndexOf('>')
    const innerStart = bodyStart + bm.index + lt + 1
    const innerEnd = bodyStart + bm.index + gt
    layers.push({
      name: m[1],
      innerStart,
      innerEnd,
      bindings: parseBindingChunks(text.slice(innerStart, innerEnd)),
    })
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

// Splice each layer's bindings back into `text`. Indices come from parseKeymap(text).
export function serializeKeymap(text, layers) {
  const sorted = [...layers].sort((a, b) => b.innerStart - a.innerStart)
  let out = text
  for (const L of sorted) {
    out = out.slice(0, L.innerStart) + serializeBindings(L.bindings) + out.slice(L.innerEnd)
  }
  return out
}

export function rawFor(b) {
  return b.behavior + (b.params.length ? ' ' + b.params.join(' ') : '')
}
