// Key metadata and small pure helpers. No DOM, no app state — everything here
// is deterministic and unit-testable.

import { rawFor } from './keymap.mjs'

/* Human-friendly glyphs for ZMK keycodes. */
export const KEY_LABELS = {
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

/* Unshifted keycode → the character Shift produces (US QWERTY). This is the
 * "shift view" the picker and keycaps surface so you can see, e.g. `1` → `!`. */
export const SHIFT_MAP = {
  N1: '!', N2: '@', N3: '#', N4: '$', N5: '%',
  N6: '^', N7: '&', N8: '*', N9: '(', N0: ')',
  GRAVE: '~', MINUS: '_', EQUAL: '+', LBKT: '{', RBKT: '}',
  BSLH: '|', SEMI: ':', SQT: '"', COMMA: '<', DOT: '>', FSLH: '?',
}

export function prettyKey(k) {
  if (!k) return '?'
  const digit = /^N(\d)$/.exec(k)
  if (digit) return digit[1]
  return KEY_LABELS[k] || k
}

/* How a keycap reads: the main (unshifted) symbol plus its Shift symbol. */
export function keycapLabel(k) {
  return { main: prettyKey(k), shift: SHIFT_MAP[k] || '' }
}

/* A short, uppercase layer name, e.g. "lower" → "LOWER". */
export function layerLabel(layer, i) {
  return ((layer && layer.name) || 'L' + i).replace(/_layer$/, '').toUpperCase()
}

/* Keycode picker groups (each keycap also carries its Shift symbol). */
export const KEYCODE_GROUPS = [
  { name: 'Letters', codes: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') },
  { name: 'Numbers', codes: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N0'] },
  { name: 'Modifiers', codes: ['LSHFT', 'LCTRL', 'LALT', 'LGUI', 'RSHFT', 'RCTRL', 'RALT', 'RGUI'] },
  { name: 'Editing', codes: ['ESC', 'TAB', 'ENTER', 'SPACE', 'BSPC', 'DELETE', 'INSERT', 'HOME', 'END', 'PG_UP', 'PG_DN'] },
  { name: 'Arrows', codes: ['LEFT', 'RIGHT', 'UP', 'DOWN'] },
  {
    name: 'Symbols',
    codes: ['GRAVE', 'MINUS', 'EQUAL', 'LBKT', 'RBKT', 'BSLH', 'SEMI', 'SQT', 'COMMA', 'DOT', 'FSLH',
      'EXCL', 'AT', 'HASH', 'DOLLAR', 'PRCNT', 'CARET', 'AMPS', 'STAR', 'LPAR', 'RPAR', 'UNDER',
      'PLUS', 'PIPE', 'TILDE', 'COLON', 'DQT', 'LBRC', 'RBRC'],
  },
  { name: 'Media', codes: ['C_VOL_UP', 'C_VOL_DN', 'C_MUTE', 'C_PP', 'C_NEXT', 'C_PREV'] },
]

/* Every keycode in the picker, used to seed the <datalist> autocomplete. */
export const COMMON_KEYCODES = KEYCODE_GROUPS.flatMap(g => g.codes)

/* The behaviors a key can be assigned. `params` names the parameter editor:
 *   keycode / layer / layerKey / bt / power / raw / null */
export const BEHAVIORS = [
  {
    v: '&kp', name: 'Key press', icon: '⌨', desc: 'A character, number, symbol or modifier', params: 'keycode',
    tip: 'Types the key normally. The corner symbol on the keycap is what Shift produces.',
  },
  {
    v: '&mo', name: 'Momentary layer', icon: '⇪', desc: 'Hold to switch layer, release to return', params: 'layer',
    tip: 'While held, the chosen layer becomes active. The layer name shows on the key.',
  },
  {
    v: '&lt', name: 'Layer-tap', icon: '⇪⌨', desc: 'Tap types a key, hold switches layer', params: 'layerKey',
    tip: 'A quick tap types the key; holding switches to the layer. e.g. tap = space, hold = LOWER.',
  },
  {
    v: '&bt', name: 'Bluetooth', icon: '⛁', desc: 'Switch or clear a Bluetooth profile', params: 'bt',
    tip: 'BT_SEL 0–4 selects a paired device slot (up to five). BT_CLR clears the current slot.',
  },
  {
    v: '&ext_power', name: 'External power', icon: '⏻', desc: 'Toggle external power (LiPo cutoff)', params: 'power',
    tip: 'Controls an external power MOSFET. EP_ON = on, EP_OFF = off, EP_TOG = toggle.',
  },
  {
    v: '&trans', name: 'Transparent', icon: '▽', desc: 'Fall through to the layer below', params: null,
    tip: 'This key does nothing here; the key on the layer beneath shows through.',
  },
  {
    v: '&none', name: 'No-op', icon: '✕', desc: 'Do nothing when pressed', params: null,
    tip: 'A dead key — ignores presses entirely.',
  },
  {
    v: '&reset', name: 'Reset', icon: '↻', desc: 'Reboot the keyboard', params: null,
    tip: 'Restarts the firmware without entering the bootloader.',
  },
  {
    v: '&bootloader', name: 'Bootloader', icon: '⚡', desc: 'Enter the bootloader', params: null,
    tip: 'Reboots into the UF2 bootloader so you can flash new firmware.',
  },
  {
    v: '__custom__', name: 'Custom', icon: '✎', desc: 'Any raw ZMK binding', params: 'raw',
    tip: 'Type a full binding, e.g. &mt LSHFT A (mod-tap) or a macro / behavior name.',
  },
]

/* The two-char label + optional Shift legend shown on a keycap / preview. */
export function labelFor(b, layerName) {
  const { behavior, params } = b
  if (behavior === '&trans') return { main: '▽', shift: '' }
  if (behavior === '&none') return { main: '✕', shift: '' }
  if (behavior === '&kp') return keycapLabel(params[0] || '')
  if (behavior === '&mo') return { main: layerName(Number(params[0])), shift: '' }
  if (behavior === '&lt') {
    return { main: prettyKey(params[1] || '') + '\n' + layerName(Number(params[0])), shift: '' }
  }
  if (behavior === '&bt') {
    return params[0] === 'BT_CLR' ? { main: 'BT✕', shift: '' } : { main: 'BT' + (params[1] ?? ''), shift: '' }
  }
  if (behavior === '&ext_power') {
    return { main: { EP_ON: 'EP+', EP_OFF: 'EP−', EP_TOG: 'EP±' }[params[0]] || 'EP', shift: '' }
  }
  if (behavior === '&reset' || behavior === '&sys_reset') return { main: 'RST', shift: '' }
  if (behavior === '&bootloader') return { main: 'BOOT', shift: '' }
  return { main: rawFor(b), shift: '' }
}

/* The visual "tint" category for a binding (drives the keycap color). */
export function kind(b) {
  const { behavior, params } = b
  if (behavior === '&trans') return 'trans'
  if (behavior === '&none' || behavior === '&reset' || behavior === '&bootloader' || behavior === '&sys_reset') return 'sys'
  if (behavior === '&kp') {
    const k = params[0] || ''
    if (/^[LR](SHFT|CTRL|ALT|GUI)$/.test(k)) return 'mod'
    if (/^(UP|DOWN|LEFT|RIGHT|PG_UP|PG_DN|HOME|END)$/.test(k)) return 'nav'
    return 'key'
  }
  if (behavior === '&mo' || behavior === '&lt') return 'layer'
  if (behavior === '&bt') return 'bt'
  if (behavior === '&ext_power') return 'power'
  return 'key'
}
