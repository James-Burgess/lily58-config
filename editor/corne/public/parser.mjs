// parser.mjs — pure parse/serialize of the Corne keymap.c `keymaps[]` array.
//
// No DOM, no dependencies. The keymap.c file has custom code (OLED keylog,
// tri-layer `layer_state_set_user`, `process_record_user`) around the
// `const uint16_t PROGMEM keymaps[][MATRIX_ROWS][MATRIX_COLS] = { ... };`
// array. This module only reads/rewrites that array; everything else is
// preserved byte-for-byte.

/** Skip a line comment starting at i; returns the index just past it. */
function skipLineComment(str, i) {
  while (i < str.length && str[i] !== '\n') i++
  return i
}

/** Skip a block comment starting at i; returns the index just past its close. */
function skipBlockComment(str, i) {
  i += 2
  while (i < str.length && !(str[i] === '*' && str[i + 1] === '/')) i++
  return i + 2
}

/** Split `str` on top-level commas (paren/brace depth 0), ignoring comments. */
export function splitTopLevel(str) {
  const out = []
  let depth = 0
  let cur = ''
  let i = 0
  while (i < str.length) {
    const c = str[i]
    if (c === '/' && str[i + 1] === '/') {
      i = skipLineComment(str, i)
      continue
    }
    if (c === '/' && str[i + 1] === '*') {
      i = skipBlockComment(str, i)
      continue
    }
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') depth--
    if (c === ',' && depth === 0) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += c
    }
    i++
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** Index of the matching close char for the open char at `openIndex`. */
function matchClose(str, openIndex, open, close) {
  let depth = 0
  let i = openIndex
  while (i < str.length) {
    const c = str[i]
    if (c === '/' && str[i + 1] === '/') {
      i = skipLineComment(str, i)
      continue
    }
    if (c === '/' && str[i + 1] === '*') {
      i = skipBlockComment(str, i)
      continue
    }
    if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) return i
    }
    i++
  }
  return -1
}

const KEYMAPS_DECL =
  /const\s+uint16_t\s+PROGMEM\s+keymaps\s*\[[^\]]*\]\[[^\]]*\]\[[^\]]*\]\s*=\s*\{/

/**
 * Parse the keymap.c source.
 * @returns {{ prefix: string, layers: Array<{name,layout,comment,keys}>, suffix: string }}
 */
export function parseKeymap(source) {
  const m = KEYMAPS_DECL.exec(source)
  if (!m) throw new Error('could not locate the keymaps[] array')

  const openBrace = source.indexOf('{', m.index)
  const closeBrace = matchClose(source, openBrace, '{', '}')
  if (closeBrace === -1) throw new Error('unbalanced braces in keymaps[]')

  const body = source.slice(openBrace + 1, closeBrace)

  const layers = []
  const layerRe = /\[_(\w+)\]\s*=\s*(\w+)\s*\(/g
  let match
  let prevEnd = 0
  while ((match = layerRe.exec(body)) !== null) {
    const openParen = match.index + match[0].length - 1
    const closeParen = matchClose(body, openParen, '(', ')')
    if (closeParen === -1) throw new Error('unbalanced parens in a layer block')

    const args = splitTopLevel(body.slice(openParen + 1, closeParen))

    // capture any /* ... */ comment sitting between the previous block and this one
    const between = body.slice(prevEnd, match.index)
    const cm = between.match(/\/\*[\s\S]*?\*\//)
    const comment = cm ? cm[0] : ''

    layers.push({
      name: match[1],
      layout: match[2],
      comment,
      keys: args,
    })
    prevEnd = closeParen + 1
  }

  return {
    prefix: source.slice(0, openBrace + 1), // up to and including the '{'
    layers,
    suffix: source.slice(closeBrace), // from the closing '}' onward
  }
}

/**
 * Serialize back to full source given a parsed object (possibly with edited keys).
 * Reuses the original prefix/suffix and per-layer comment/layout/name.
 */
export function serializeKeymap(parsed) {
  const blocks = parsed.layers.map((layer) => formatLayer(layer))
  return parsed.prefix + '\n' + blocks.join('\n\n') + '\n' + parsed.suffix
}

/** Format one layer as a LAYOUT_split_3x6_3(...) block (12/12/12/6). */
export function formatLayer(layer) {
  const keys = layer.keys
  if (keys.length !== 42) {
    throw new Error(`layer ${layer.name} has ${keys.length} keys (expected 42)`)
  }
  const width = Math.max(8, ...keys.map((k) => k.length))
  const pad = (k) => k.padEnd(width)
  const row = (arr) => arr.map(pad).join(', ')

  const lines = []
  if (layer.comment) lines.push(`    ${layer.comment}`)
  lines.push(`    [_${layer.name}] = ${layer.layout}(`)
  lines.push(`        ${row(keys.slice(0, 12))},`)
  lines.push(`        ${row(keys.slice(12, 24))},`)
  lines.push(`        ${row(keys.slice(24, 36))},`)
  // thumb row: 3 left, a wider gap, 3 right (mirrors the split)
  const leftThumb = keys.slice(36, 39).map(pad).join(', ')
  const rightThumb = keys.slice(39, 42).map(pad).join(', ')
  lines.push(`                          ${leftThumb}, ${rightThumb}`)
  lines.push('    ),')
  return lines.join('\n')
}
