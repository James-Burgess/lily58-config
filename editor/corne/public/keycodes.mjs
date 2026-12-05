// keycodes.mjs — QMK keycode metadata + pure helpers (no DOM).

export const LAYER_NAMES = ['QWERTY', 'LOWER', 'RAISE', 'ADJUST']

// US keyboard shift map
const SHIFT = {
  '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&',
  '8': '*', '9': '(', '0': ')', '-': '_', '=': '+', '[': '{', ']': '}', '\\': '|',
  ';': ':', "'": '"', ',': '<', '.': '>', '/': '?',
}

// character for each KC_<NAME> letter/number/symbol (lowercase where applicable)
const CHAR = {
  A: 'a', B: 'b', C: 'c', D: 'd', E: 'e', F: 'f', G: 'g', H: 'h', I: 'i', J: 'j',
  K: 'k', L: 'l', M: 'm', N: 'n', O: 'o', P: 'p', Q: 'q', R: 'r', S: 's', T: 't',
  U: 'u', V: 'v', W: 'w', X: 'x', Y: 'y', Z: 'z',
  '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7',
  '8': '8', '9': '9',
  MINS: '-', EQL: '=', LBRC: '[', RBRC: ']', BSLS: '\\', SCLN: ';', QUOT: "'",
  GRV: '`', COMM: ',', DOT: '.', SLSH: '/',
}

// special / named keycodes -> [label, sub]
const SPECIAL = {
  KC_ESC: ['Esc', null], KC_TAB: ['Tab', null], KC_SPC: ['Space', null],
  KC_ENT: ['Enter', null], KC_BSPC: ['Backspace', null], KC_CAPS: ['Caps', null],
  KC_INS: ['Ins', null], KC_DEL: ['Del', null], KC_HOME: ['Home', null],
  KC_END: ['End', null], KC_PGUP: ['PgUp', null], KC_PGDN: ['PgDn', null],
  KC_UP: ['↑', 'Up'], KC_DOWN: ['↓', 'Down'], KC_LEFT: ['←', 'Left'], KC_RGHT: ['→', 'Right'],
  KC_PSCR: ['PrtSc', null], KC_PAUS: ['Pause', null], KC_NLCK: ['NumLk', null],
  KC_SLCK: ['ScrLk', null], KC_APP: ['Menu', null],
  KC_LCTL: ['Ctrl', null], KC_LSFT: ['Shift', null], KC_LALT: ['Alt', null],
  KC_LGUI: ['Gui', null], KC_RCTL: ['RCtrl', null], KC_RSFT: ['RShift', null],
  KC_RALT: ['RAlt', null], KC_RGUI: ['RGui', null],
  KC_VOLU: ['Vol+', null], KC_VOLD: ['Vol−', null], KC_MUTE: ['Mute', null],
  KC_MPLY: ['Play', null], KC_MNXT: ['Next', null], KC_MPRV: ['Prev', null],
  KC_MSTP: ['Stop', null],
}

// RGB Matrix controls used by this keymap + a few extras
const RGB = {
  RM_TOGG: 'Toggle', RM_NEXT: 'Next mode', RM_PREV: 'Prev mode',
  RM_HUEU: 'Hue +', RM_HUED: 'Hue −', RM_SATU: 'Sat +', RM_SATD: 'Sat −',
  RM_VALU: 'Val +', RM_VALD: 'Val −', RM_SPDU: 'Speed +', RM_SPDD: 'Speed −',
}

const BOOT = {
  QK_BOOT: 'Bootloader', QK_RBT: 'Reboot',
}

// layer function names (each takes a layer number, LT also takes a keycode)
export const LAYER_FUNCS = [
  { id: 'MO', label: 'Momentary', hint: 'hold to activate layer' },
  { id: 'TG', label: 'Toggle', hint: 'tap to toggle layer' },
  { id: 'TO', label: 'Switch', hint: 'activate layer, disable others' },
  { id: 'TT', label: 'Tap-toggle', hint: 'tap = toggle, hold = momentary' },
  { id: 'OSL', label: 'One-shot', hint: 'activate until next key' },
  { id: 'LT', label: 'Layer-tap', hint: 'hold = layer, tap = key' },
]

const TRNS = '_______'
const NO = 'XXXXXXX'

/**
 * Resolve an arbitrary keycode string to display info.
 * @returns {{label:string, sub:string|null, kind:string}}
 */
export function info(id) {
  if (id === TRNS || id === 'KC_TRNS') return { label: '·', sub: 'transparent', kind: 'trns' }
  if (id === NO || id === 'KC_NO') return { label: '∅', sub: 'no-op', kind: 'no' }

  // layer function: MO(x) / TG(x) / TO(x) / TT(x) / OSL(x)
  let m = id.match(/^(MO|TG|TO|TT|OSL)\(_?(\w+)\)$/)
  if (m) {
    const fn = m[1]
    const arg = m[2]
    const layer = LAYER_NAMES.indexOf(arg)
    const label = layer >= 0 ? LAYER_NAMES[layer] : arg
    return { label: fn, sub: label, kind: 'layer' }
  }

  // layer-tap: LT(n, KC_X)
  m = id.match(/^LT\((\d+),\s*(.+)\)$/)
  if (m) {
    const layer = Number(m[1])
    const sub = LAYER_NAMES[layer] || `L${layer}`
    return { label: 'LT', sub: `${sub} + ${info(m[2]).label}`, kind: 'layer' }
  }

  // standalone prefixed codes (RGB Matrix RM_*, boot QK_*)
  if (RGB[id]) return { label: RGB[id], sub: null, kind: 'rgb' }
  if (BOOT[id]) return { label: BOOT[id], sub: null, kind: 'boot' }

  // plain KC_*
  m = id.match(/^KC_(\w+)$/)
  if (m) {
    const name = m[1]
    if (CHAR[name] != null) {
      const ch = CHAR[name]
      if (/^[a-z]$/.test(ch)) return { label: ch.toUpperCase(), sub: null, kind: 'char' }
      return { label: ch, sub: SHIFT[ch] || null, kind: 'char' }
    }
    if (SPECIAL[id]) return { label: SPECIAL[id][0], sub: SPECIAL[id][1], kind: 'special' }
    // F-keys and anything else
    if (/^F\d+$/.test(name)) return { label: name, sub: null, kind: 'fkey' }
    return { label: name, sub: null, kind: 'kc' }
  }

  return { label: id, sub: null, kind: 'raw' }
}

/** Short one-line label for a key (used in the key list/buttons). */
export function labelFor(id) {
  const i = info(id)
  return i.sub ? `${i.label} ${i.sub}` : i.label
}

// Flat, searchable candidate list for the picker (id + group only; label/sub
// come from info()).
const kc = (n) => 'KC_' + n
const _letters = Object.keys(CHAR).filter((k) => /^[A-Z]$/.test(k)).map((k) => ({ id: kc(k), group: 'Letters' }))
const _numbers = Object.keys(CHAR).filter((k) => /^[0-9]$/.test(k)).map((k) => ({ id: kc(k), group: 'Numbers' }))
const _fkeys = Array.from({ length: 12 }, (_, i) => ({ id: kc('F' + (i + 1)), group: 'Function' }))
const _punct = ['MINS', 'EQL', 'LBRC', 'RBRC', 'BSLS', 'SCLN', 'QUOT', 'GRV', 'COMM', 'DOT', 'SLSH']
  .map((n) => ({ id: kc(n), group: 'Punctuation' }))
const _nav = ['UP', 'DOWN', 'LEFT', 'RGHT', 'HOME', 'END', 'PGUP', 'PGDN', 'INS', 'DEL']
  .map((n) => ({ id: kc(n), group: 'Navigation' }))
const _mods = ['LCTL', 'LSFT', 'LALT', 'LGUI', 'RCTL', 'RSFT', 'RALT', 'RGUI']
  .map((n) => ({ id: kc(n), group: 'Modifiers' }))
const _special = ['ESC', 'TAB', 'SPC', 'ENT', 'BSPC', 'CAPS', 'PSCR', 'PAUS', 'NLCK', 'SLCK', 'APP']
  .map((n) => ({ id: kc(n), group: 'Special' }))
const _media = ['VOLU', 'VOLD', 'MUTE', 'MPLY', 'MNXT', 'MPRV', 'MSTP']
  .map((n) => ({ id: kc(n), group: 'Media' }))
const _rgb = Object.keys(RGB).map((id) => ({ id, group: 'RGB Matrix' }))
const _boot = Object.keys(BOOT).map((id) => ({ id, group: 'Boot' }))

export const CANDIDATES = [
  { id: TRNS, group: 'Special' },
  { id: NO, group: 'Special' },
  ..._letters,
  ..._numbers,
  ..._fkeys,
  ..._punct,
  ..._nav,
  ..._mods,
  ..._special,
  ..._media,
  ..._rgb,
  ..._boot,
]

/**
 * How the shared board renders a key: the CSS kind class (same palette as the
 * Lily58 editor), the big legend and the small corner legend.
 * @returns {{kind:string, main:string, shift:string|null}}
 */
export function view(id) {
  const i = info(id)
  let kind = 'key'
  let shift = null
  switch (i.kind) {
    case 'trns': kind = 'trans'; break
    case 'no':
    case 'boot': kind = 'sys'; break
    case 'layer': kind = 'layer'; shift = i.sub; break
    case 'rgb': kind = 'light'; break
    case 'char': shift = i.sub; break
    default:
      if (/^KC_[LR](CTL|SFT|ALT|GUI)$/.test(id)) kind = 'mod'
      else if (/^KC_(UP|DOWN|LEFT|RGHT|HOME|END|PGUP|PGDN)$/.test(id)) kind = 'nav'
  }
  return { kind, main: i.label, shift }
}
