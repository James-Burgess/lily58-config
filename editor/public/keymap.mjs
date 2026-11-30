// Pure ZMK keymap parsing / serialization. No DOM, no dependencies.
//
// We only ever touch the `bindings = <...>;` region of each layer block.
// Everything else in the file (includes, comments, sensor-bindings, the
// surrounding devicetree) is preserved byte-for-byte.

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

const KEY_LABELS = {
  LSHFT: '⇧', RSHFT: '⇧', LCTRL: '⌃', RCTRL: '⌃', LALT: '⌥', RALT: '⌥',
  LGUI: '⌘', RGUI: '⌘', SPACE: '␣', ENTER: '⏎', BSPC: '⌫', DELETE: '⌦',
  TAB: '⇥', ESC: '⎋', LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓',
  SEMI: ';', SQT: "'", COMMA: ',', DOT: '.', FSLH: '/', BSLH: '\\',
  MINUS: '-', EQUAL: '=', GRAVE: '`', LBKT: '[', RBKT: ']',
  LBRC: '{', RBRC: '}', PIPE: '|', TILDE: '~', EXCL: '!', AT: '@',
  HASH: '#', DOLLAR: '$', PRCNT: '%', CARET: '^', AMPS: '&', STAR: '*',
  LPAR: '(', RPAR: ')', UNDER: '_', PLUS: '+', COLON: ':', DQT: '"',
  KP_PLUS: '＋', KP_MINUS: '−', KP_MULTIPLY: '×', KP_DIVIDE: '÷',
  C_VOL_UP: 'vol+', C_VOL_DN: 'vol−', C_MUTE: 'mute',
}

function prettyKey(k) {
  if (!k) return '?'
  const digit = /^N(\d)$/.exec(k)
  if (digit) return digit[1]
  return KEY_LABELS[k] || k
}

export function labelFor(b) {
  const { behavior, params } = b
  if (behavior === '&trans') return '▽'
  if (behavior === '&none') return '✕'
  if (behavior === '&kp') return prettyKey(params[0] || '')
  if (behavior === '&mo') return 'L' + (params[0] ?? '?')
  if (behavior === '&lt') return prettyKey(params[1] || '') + '\nL' + (params[0] ?? '?')
  if (behavior === '&bt') return params[0] === 'BT_CLR' ? 'BT✕' : 'BT' + (params[1] ?? '')
  if (behavior === '&ext_power') {
    return { EP_ON: 'EP+', EP_OFF: 'EP−', EP_TOG: 'EP±' }[params[0]] || 'EP'
  }
  if (behavior === '&reset' || behavior === '&sys_reset') return 'RST'
  if (behavior === '&bootloader') return 'BOOT'
  return rawFor(b)
}

export const BEHAVIORS = [
  { v: '&kp', label: '&kp — key press', hint: 'Keycode, e.g. A, ESC, LSHFT, N1, C_VOL_UP' },
  { v: '&mo', label: '&mo — momentary layer', hint: 'Layer number, e.g. 1' },
  { v: '&lt', label: '&lt — layer-tap', hint: 'Layer then keycode, e.g. 1 SPACE' },
  { v: '&bt', label: '&bt — bluetooth', hint: 'BT_SEL 0 … BT_SEL 4, or BT_CLR' },
  { v: '&ext_power', label: '&ext_power — power', hint: 'EP_ON, EP_OFF or EP_TOG' },
  { v: '&trans', label: '&trans — transparent', hint: 'No params' },
  { v: '&none', label: '&none — no-op', hint: 'No params' },
  { v: '&reset', label: '&reset — reboot', hint: 'No params' },
  { v: '&bootloader', label: '&bootloader', hint: 'No params' },
  { v: '__custom__', label: 'custom…', hint: 'Full binding, e.g. &mt LSHFT A' },
]

export const COMMON_KEYCODES = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  'N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'LSHFT', 'RSHFT', 'LCTRL', 'RCTRL', 'LALT', 'RALT', 'LGUI', 'RGUI',
  'ESC', 'TAB', 'ENTER', 'SPACE', 'BSPC', 'DELETE', 'INSERT', 'HOME', 'END',
  'PG_UP', 'PG_DN', 'LEFT', 'RIGHT', 'UP', 'DOWN', 'CAPS', 'PRINTSCREEN',
  'GRAVE', 'MINUS', 'EQUAL', 'LBKT', 'RBKT', 'BSLH', 'SEMI', 'SQT', 'COMMA',
  'DOT', 'FSLH', 'EXCL', 'AT', 'HASH', 'DOLLAR', 'PRCNT', 'CARET', 'AMPS',
  'STAR', 'LPAR', 'RPAR', 'UNDER', 'PLUS', 'PIPE', 'TILDE', 'COLON', 'DQT',
  'LBRC', 'RBRC',
  'KP_PLUS', 'KP_MINUS', 'KP_MULTIPLY', 'KP_DIVIDE', 'KP_ENTER',
  'C_VOL_UP', 'C_VOL_DN', 'C_MUTE', 'C_PP', 'C_NEXT', 'C_PREV',
]
