// Key + behavior metadata and small pure helpers. No DOM, no app state —
// everything here is deterministic and unit-testable.
//
// The goal is to expose the *entire* ZMK stack: every canonical keycode and
// every built-in behavior, each with a human label and a plain-English note.

import { rawFor } from './keymap.mjs'

/* ------------------------------------------------------------------ keycodes */

/* Human-friendly glyphs for ZMK keycodes (unshifted / primary symbol). */
export const KEY_LABELS = {
  // modifiers
  LSHFT: '⇧', RSHFT: '⇧', LCTRL: '⌃', RCTRL: '⌃', LALT: '⌥', RALT: '⌥',
  LGUI: '⌘', RGUI: '⌘',
  // editing / whitespace
  SPACE: '␣', ENTER: '⏎', RETURN: '⏎', BSPC: '⌫', BACKSPACE: '⌫', DELETE: '⌦',
  TAB: '⇥', ESC: '⎋', ESCAPE: '⎋', INSERT: 'Ins', CAPS: '⇪', CAPSLOCK: '⇪',
  // navigation
  LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓',
  HOME: 'Home', END: 'End', PG_UP: 'PgUp', PG_DN: 'PgDn',
  // punctuation (unshifted)
  SEMI: ';', SQT: "'", COMMA: ',', DOT: '.', FSLH: '/', BSLH: '\\',
  MINUS: '-', EQUAL: '=', GRAVE: '`', LBKT: '[', RBKT: ']',
  // punctuation (shifted)
  LBRC: '{', RBRC: '}', PIPE: '|', TILDE: '~', EXCL: '!', AT: '@',
  HASH: '#', DOLLAR: '$', PRCNT: '%', CARET: '^', AMPS: '&', ASTERISK: '*',
  STAR: '*', LPAR: '(', RPAR: ')', UNDER: '_', UNDERSCORE: '_', PLUS: '+',
  COLON: ':', DQT: '"', LT: '<', GT: '>', QUESTION: '?',
  // keypad
  KP_PLUS: '+', KP_MINUS: '−', KP_MULTIPLY: '×', KP_DIVIDE: '÷', KP_EQUAL: '=',
  KP_ENTER: '⏎', KP_DOT: '.', KP_COMMA: ',', KP_NLCK: 'Num', KP_CLEAR: 'Clr',
  // media / consumer
  C_VOL_UP: 'vol+', C_VOL_DN: 'vol−', C_VOLUME_UP: 'vol+', C_VOLUME_DOWN: 'vol−',
  C_MUTE: 'mute', C_PLAY_PAUSE: '⏯', C_PP: '⏯', C_PREVIOUS: '⏮', C_PREV: '⏮',
  C_NEXT: '⏭', C_STOP: '⏹', C_EJECT: '⏏', C_BRI_UP: '☀+', C_BRI_DN: '☀−',
  C_BRI_INC: '☀+', C_BRI_DEC: '☀−', C_MEDIA_HOME: '🏠', C_AC_BACK: '↩',
  C_AC_FORWARD: '↪', C_AC_REFRESH: '⟳', C_AC_HOME: '🏠', C_AC_SEARCH: '🔎',
  C_AL_CALC: '🖩', C_AL_MAIL: '✉', C_AL_WWW: '🌐',
  // system
  SYS_PWR: '⏻', PWR: '⏻', SYS_SLEEP: '🌙', SYS_WAKE: '⏰',
  // mouse
  MOVE_UP: '⬆', MOVE_DOWN: '⬇', MOVE_LEFT: '⬅', MOVE_RIGHT: '➡',
  SCRL_UP: '⇧', SCRL_DOWN: '⇩', SCRL_LEFT: '⇦', SCRL_RIGHT: '⇨',
  MB1: '🖱L', MB2: '🖱M', MB3: '🖱R', MB4: '🖱4', MB5: '🖱5',
  // misc
  K_APP: '☰', NUBS: '\\', NUHS: '#', GLOBE: '🌐', MENU: '☰',
}

/* Unshifted keycode → the character Shift produces (US QWERTY). This drives the
 * "shift view" so you can see, e.g. `1` → `!`. It is informational only: the
 * key itself types its *unshifted* symbol. */
export const SHIFT_MAP = {
  N1: '!', N2: '@', N3: '#', N4: '$', N5: '%',
  N6: '^', N7: '&', N8: '*', N9: '(', N0: ')',
  GRAVE: '~', MINUS: '_', EQUAL: '+', LBKT: '{', RBKT: '}',
  BSLH: '|', SEMI: ':', SQT: '"', COMMA: '<', DOT: '>', FSLH: '?',
}

/* Display a raw keycode as a friendly glyph. */
export function prettyKey(k) {
  if (!k) return '?'
  const digit = /^N(\d)$/.exec(k)
  if (digit) return digit[1]
  const kp = /^KP_N(\d)$/.exec(k)
  if (kp) return kp[1]
  const fn = /^F(\d+)$/.exec(k)
  if (fn) return 'F' + fn[1]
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

/* ------------------------------------------------------------------ keycode groups */

/* Every canonical ZMK keycode, grouped for the picker. `codes` are the ZMK
 * identifiers; the picker renders a glyph for each and, where relevant, the
 * Shift symbol in the corner. */
export const KEYCODE_GROUPS = [
  { name: 'Letters', hint: 'Plain letter keys — Shift gives the capital.', codes: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') },
  {
    name: 'Numbers', hint: 'Plain number keys. The corner symbol is only what Shift would type — this key itself types the number.',
    codes: ['N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N0'],
  },
  { name: 'Function keys', hint: 'F1–F24, for app shortcuts and media controls.', codes: Array.from({ length: 24 }, (_, i) => 'F' + (i + 1)) },
  { name: 'Modifiers', hint: 'Shift, Control, Alt/⌥ and Gui/⌘. These modify the next key you press.', codes: ['LSHFT', 'LCTRL', 'LALT', 'LGUI', 'RSHFT', 'RCTRL', 'RALT', 'RGUI'] },
  { name: 'Editing', hint: 'Backspace, Enter, Tab, Escape, and the navigation cluster.', codes: ['BSPC', 'ENTER', 'TAB', 'ESC', 'SPACE', 'DELETE', 'INSERT', 'HOME', 'END', 'PG_UP', 'PG_DN', 'CAPS', 'NLCK', 'SCROLLLOCK', 'PRINTSCREEN', 'PAUSE_BREAK', 'K_APP'] },
  { name: 'Arrows', hint: 'Cursor keys.', codes: ['LEFT', 'RIGHT', 'UP', 'DOWN'] },
  {
    name: 'Symbols', hint: 'Punctuation. The shifted ones (!, @, # …) type their symbol directly — no Shift needed.',
    codes: ['GRAVE', 'MINUS', 'EQUAL', 'LBKT', 'RBKT', 'BSLH', 'SEMI', 'SQT', 'COMMA', 'DOT', 'FSLH',
      'EXCL', 'AT', 'HASH', 'DOLLAR', 'PRCNT', 'CARET', 'AMPS', 'ASTERISK', 'LPAR', 'RPAR', 'UNDER',
      'PLUS', 'PIPE', 'TILDE', 'COLON', 'DQT', 'LT', 'GT', 'QUESTION', 'LBRC', 'RBRC', 'NUBS', 'NUHS'],
  },
  { name: 'Keypad', hint: 'The numeric keypad. On a laptop these still send the distinct keypad codes.', codes: ['KP_N0', 'KP_N1', 'KP_N2', 'KP_N3', 'KP_N4', 'KP_N5', 'KP_N6', 'KP_N7', 'KP_N8', 'KP_N9', 'KP_PLUS', 'KP_MINUS', 'KP_MULTIPLY', 'KP_DIVIDE', 'KP_EQUAL', 'KP_ENTER', 'KP_DOT', 'KP_COMMA', 'KP_NLCK', 'KP_CLEAR'] },
  { name: 'Media', hint: 'Consumer / media keys: volume, playback, brightness, launch apps.', codes: ['C_VOL_UP', 'C_VOL_DN', 'C_MUTE', 'C_PLAY_PAUSE', 'C_PREVIOUS', 'C_NEXT', 'C_STOP', 'C_EJECT', 'C_BRI_UP', 'C_BRI_DN', 'C_MEDIA_HOME', 'C_AC_BACK', 'C_AC_FORWARD', 'C_AC_REFRESH', 'C_AC_HOME', 'C_AC_SEARCH', 'C_AC_BOOKMARKS', 'C_AL_CALC', 'C_AL_MAIL', 'C_AL_WWW'] },
  { name: 'International', hint: 'Language-switch and international keys.', codes: ['LANG1', 'LANG2', 'LANG3', 'LANG4', 'LANG5', 'INT_YEN', 'INT_RO', 'INT_KANA', 'INT_HENKAN', 'INT_MUHENKAN'] },
  { name: 'System', hint: 'Host power / sleep / wake control.', codes: ['SYS_PWR', 'SYS_SLEEP', 'SYS_WAKE'] },
  { name: 'Mouse move', hint: 'For the &mmv (mouse move) behavior — nudges the pointer.', codes: ['MOVE_UP', 'MOVE_DOWN', 'MOVE_LEFT', 'MOVE_RIGHT'] },
  { name: 'Mouse scroll', hint: 'For the &msc (mouse scroll) behavior.', codes: ['SCRL_UP', 'SCRL_DOWN', 'SCRL_LEFT', 'SCRL_RIGHT'] },
  { name: 'Mouse buttons', hint: 'For the &mkp (mouse click) behavior.', codes: ['MB1', 'MB2', 'MB3', 'MB4', 'MB5'] },
]

/* Every keycode in the picker, used to seed the <datalist> autocomplete. */
export const COMMON_KEYCODES = KEYCODE_GROUPS.flatMap(g => g.codes)

/* Keycodes that are valid as the first (modifier) argument of &mt / &sk. */
export const MODIFIER_KEYCODES = ['LSHFT', 'LCTRL', 'LALT', 'LGUI', 'RSHFT', 'RCTRL', 'RALT', 'RGUI']

/* ------------------------------------------------------------------ behavior commands */

export const BT_OPTIONS = [
  ['BT_SEL 0', 'Profile 1'], ['BT_SEL 1', 'Profile 2'], ['BT_SEL 2', 'Profile 3'],
  ['BT_SEL 3', 'Profile 4'], ['BT_SEL 4', 'Profile 5'], ['BT_CLR', 'Clear current'],
]

export const POWER_OPTIONS = [['EP_ON', 'On'], ['EP_OFF', 'Off'], ['EP_TOG', 'Toggle']]

export const OUT_OPTIONS = [['OUT_USB', 'USB'], ['OUT_BLE', 'Bluetooth'], ['OUT_TOG', 'Toggle'], ['OUT_NONE', 'None']]

export const RGB_OPTIONS = [
  ['RGB_TOG', 'Toggle'], ['RGB_ON', 'On'], ['RGB_OFF', 'Off'],
  ['RGB_HUI', 'Hue +'], ['RGB_HUD', 'Hue −'], ['RGB_SAI', 'Sat +'], ['RGB_SAD', 'Sat −'],
  ['RGB_BRI', 'Bright +'], ['RGB_BRD', 'Bright −'], ['RGB_SPI', 'Speed +'], ['RGB_SPD', 'Speed −'],
  ['RGB_EFF', 'Effect +'], ['RGB_EFR', 'Effect −'],
]

export const BL_OPTIONS = [
  ['BL_ON', 'On'], ['BL_OFF', 'Off'], ['BL_TOG', 'Toggle'],
  ['BL_INC', 'Brighter'], ['BL_DEC', 'Dimmer'], ['BL_CYCLE', 'Cycle'],
]

/* ------------------------------------------------------------------ behaviors */

/* Each behavior: `params` names the parameter editor (see editors.mjs), `group`
 * buckets it in the picker, and `tip` is the plain-English explanation shown in
 * the panel. */
export const BEHAVIORS = [
  // --- typing ------------------------------------------------------------
  {
    v: '&kp', name: 'Key press', icon: '⌨', group: 'Typing', params: 'keycode',
    desc: 'Type a character, number, symbol, modifier or media key',
    tip: 'The workhorse. The key sends its unshifted symbol; the small corner glyph on a keycap is only what Shift would produce — it is not part of this binding. For a plain number, just pick 1–0: it types the number.',
  },

  // --- hold-tap ------------------------------------------------------------
  {
    v: '&lt', name: 'Layer-tap', icon: '⇪⌨', group: 'Hold-tap', params: 'layerKey',
    desc: 'Tap = a key, hold = switch layer',
    tip: 'A quick tap types the key; holding switches to the layer. The classic: tap = Space, hold = LOWER. On the thumbs this is how you reach your symbols layer without a dedicated layer key.',
  },
  {
    v: '&mt', name: 'Mod-tap', icon: '⌥⌨', group: 'Hold-tap', params: 'modKey',
    desc: 'Tap = a key, hold = a modifier',
    tip: 'Home-row mods, or Shift-as-a-key. Tapping types the key; holding applies the modifier to the next key. e.g. tap = A, hold = Shift (space-cadet shift).',
  },

  // --- layers ------------------------------------------------------------
  {
    v: '&mo', name: 'Momentary layer', icon: '⇪', group: 'Layers', params: 'layer',
    desc: 'Hold to switch layer, release to return',
    tip: 'The layer is active only while the key is held. Release and you fall back to the previous layer.',
  },
  {
    v: '&to', name: 'To layer', icon: '→⇪', group: 'Layers', params: 'layer',
    desc: 'Switch to a layer and stay there',
    tip: 'Changes the active layer until something else changes it — no need to hold.',
  },
  {
    v: '&tog', name: 'Toggle layer', icon: '⇄⇪', group: 'Layers', params: 'layer',
    desc: 'Tap to turn a layer on or off',
    tip: 'Each press flips the layer on/off. Useful for a numpad or game layer you switch into for a while.',
  },
  {
    v: '&sl', name: 'Sticky layer', icon: '¹⇪', group: 'Layers', params: 'layer',
    desc: 'Layer for the next key press only',
    tip: 'One-shot layer: the layer stays active for the next key, then releases automatically. Great for rare symbols without holding anything.',
  },

  // --- one-shot ------------------------------------------------------------
  {
    v: '&sk', name: 'Sticky key (one-shot)', icon: '¹⌥', group: 'One-shot', params: 'mod',
    desc: 'Modifier for the next key press only',
    tip: 'Tap once, then tap the key you want modified — no holding. e.g. one-shot Shift for a single capital letter.',
  },

  // --- built-ins ------------------------------------------------------------
  {
    v: '&caps_word', name: 'Caps Word', icon: 'CW', group: 'Built-ins', params: 'none',
    desc: 'Capitalize the next word, then auto-release',
    tip: 'Everything up to the next space is SHIFTED — perfect for acronyms like THIS or camelCase. It turns off automatically at word end.',
  },
  {
    v: '&key_repeat', name: 'Key repeat', icon: '↻', group: 'Built-ins', params: 'none',
    desc: 'Re-send the last key that was pressed',
    tip: 'Repeats the most recently used key, like a mouse auto-repeat. Handy for F5-style repeat actions.',
  },
  {
    v: '&gresc', name: 'Grave-escape', icon: '⎋`', group: 'Built-ins', params: 'none',
    desc: 'Esc when held with mods, ` when tapped',
    tip: 'Tapping types the backtick `; holding with a modifier (Ctrl/Cmd) sends Escape. The vim/terminal escape key.',
  },
  {
    v: '&kt', name: 'Key toggle', icon: '⇄⌨', group: 'Built-ins', params: 'keycode',
    desc: 'Tap a key to press-and-hold it, tap again to release',
    tip: 'Toggles a key down/up. Use for a latchable modifier or a key you want to stay held (e.g. a push-to-talk key).',
  },

  // --- wireless ------------------------------------------------------------
  {
    v: '&bt', name: 'Bluetooth', icon: '⛁', group: 'Wireless', params: 'bt',
    desc: 'Switch or clear a Bluetooth profile',
    tip: 'BT_SEL 0–4 selects a paired device slot (up to five). BT_CLR clears the current slot so you can re-pair.',
  },
  {
    v: '&out', name: 'Output select', icon: '⇄⇄', group: 'Wireless', params: 'out',
    desc: 'Route output to USB or Bluetooth',
    tip: 'Choose where keystrokes go: USB cable, Bluetooth, or toggle between them.',
  },

  // --- power / reset ------------------------------------------------------------
  {
    v: '&ext_power', name: 'External power', icon: '⏻', group: 'Power / reset', params: 'power',
    desc: 'Toggle the external power (LiPo cutoff)',
    tip: 'Controls the external-power MOSFET used for OLEDs and peripherals. EP_ON / EP_OFF / EP_TOG.',
  },
  {
    v: '&soft_off', name: 'Soft off', icon: '⏻✕', group: 'Power / reset', params: 'none',
    desc: 'Power the keyboard down into deep sleep',
    tip: 'Turns the board off. Wake it by pressing the key again (or the reset button). Saves battery between uses.',
  },
  {
    v: '&bootloader', name: 'Bootloader', icon: '⚡', group: 'Power / reset', params: 'none',
    desc: 'Reboot into the UF2 bootloader',
    tip: 'Enters the bootloader so you can flash new firmware by copying a UF2 file onto the drive.',
  },
  {
    v: '&sys_reset', name: 'Reset', icon: '↻', group: 'Power / reset', params: 'none',
    desc: 'Reboot the firmware',
    tip: 'Restarts the keyboard without entering the bootloader.',
  },

  // --- lighting ------------------------------------------------------------
  {
    v: '&rgb_ug', name: 'RGB underglow', icon: '🌈', group: 'Lighting', params: 'rgb',
    desc: 'Control an RGB underglow strip',
    tip: 'Requires a configured RGB strip (the stock nice!nano Lily58 has none). Hue, saturation, brightness, speed and effect controls.',
  },
  {
    v: '&bl', name: 'Backlight', icon: '💡', group: 'Lighting', params: 'bl',
    desc: 'Control a monochrome backlight',
    tip: 'Requires backlight-capable hardware. On/off, brighter/dimmer, or cycle.',
  },

  // --- mouse ------------------------------------------------------------
  {
    v: '&mmv', name: 'Mouse move', icon: '🖱', group: 'Mouse', params: 'keycode',
    desc: 'Nudge the pointer in a direction',
    tip: 'Each press moves the mouse a step. Combine with &mkp for a full mouse layer.',
  },
  {
    v: '&msc', name: 'Mouse scroll', icon: '🖱↕', group: 'Mouse', params: 'keycode',
    desc: 'Scroll in a direction',
    tip: 'Scrolls the wheel up/down/left/right. Pair with &mmv on the same layer.',
  },
  {
    v: '&mkp', name: 'Mouse click', icon: '🖱◉', group: 'Mouse', params: 'keycode',
    desc: 'Send a mouse button press',
    tip: 'MB1 = left, MB2 = middle, MB3 = right, MB4/MB5 = side buttons.',
  },

  // --- misc ------------------------------------------------------------
  {
    v: '&trans', name: 'Transparent', icon: '▽', group: 'Misc', params: 'none',
    desc: 'Fall through to the layer below',
    tip: 'This key does nothing here; the key on the layer beneath shows through. The default for new layers.',
  },
  {
    v: '&none', name: 'No-op', icon: '✕', group: 'Misc', params: 'none',
    desc: 'Do nothing when pressed',
    tip: 'A dead key — ignores presses entirely.',
  },

  // --- custom ------------------------------------------------------------
  {
    v: '__custom__', name: 'Custom / advanced', icon: '✎', group: 'Custom', params: 'raw',
    desc: 'Any raw ZMK binding',
    tip: 'Type a full binding, e.g. &mt LSHFT A. Also where you reference custom behaviors you define in the keymap — macros (&macro) and tap-dances (&td) — since those need a <behaviors> block the editor does not write.',
  },
]

/* The picker groups, in display order. */
export const BEHAVIOR_GROUPS = [...new Set(BEHAVIORS.map(b => b.group))]

export function behaviorsIn(group) {
  return BEHAVIORS.filter(b => b.group === group)
}

/* ------------------------------------------------------------------ rendering */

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
  if (behavior === '&mt') {
    return { main: prettyKey(params[1] || '') + '\n' + prettyKey(params[0] || ''), shift: '' }
  }
  if (behavior === '&sk') return { main: '¹' + prettyKey(params[0] || ''), shift: '' }
  if (behavior === '&sl') return { main: '¹' + layerName(Number(params[0])), shift: '' }
  if (behavior === '&to') return { main: '→' + layerName(Number(params[0])), shift: '' }
  if (behavior === '&tog') return { main: '⇄' + layerName(Number(params[0])), shift: '' }
  if (behavior === '&caps_word') return { main: 'CW', shift: '' }
  if (behavior === '&key_repeat') return { main: '↻', shift: '' }
  if (behavior === '&gresc') return { main: '⎋`', shift: '' }
  if (behavior === '&kt') return { main: '⇄' + prettyKey(params[0] || ''), shift: '' }
  if (behavior === '&bt') {
    return params[0] === 'BT_CLR' ? { main: 'BT✕', shift: '' } : { main: 'BT' + (params[1] ?? ''), shift: '' }
  }
  if (behavior === '&out') return { main: 'OUT', shift: '' }
  if (behavior === '&ext_power') {
    return { main: { EP_ON: 'EP+', EP_OFF: 'EP−', EP_TOG: 'EP±' }[params[0]] || 'EP', shift: '' }
  }
  if (behavior === '&soft_off') return { main: 'OFF', shift: '' }
  if (behavior === '&rgb_ug') return { main: 'RGB', shift: '' }
  if (behavior === '&bl') return { main: 'BL', shift: '' }
  if (behavior === '&mmv') return { main: '🖱' + (KEY_LABELS[params[0]] || ''), shift: '' }
  if (behavior === '&msc') return { main: '🖱' + (KEY_LABELS[params[0]] || ''), shift: '' }
  if (behavior === '&mkp') return { main: KEY_LABELS[params[0]] || '🖱', shift: '' }
  if (behavior === '&sys_reset') return { main: 'RST', shift: '' }
  if (behavior === '&bootloader') return { main: 'BOOT', shift: '' }
  return { main: rawFor(b), shift: '' }
}

/* The visual "tint" category for a binding (drives the keycap color). */
export function kind(b) {
  const { behavior, params } = b
  if (behavior === '&trans') return 'trans'
  if (behavior === '&none' || behavior === '&sys_reset' || behavior === '&bootloader' || behavior === '&soft_off') return 'sys'
  if (behavior === '&kp') {
    const k = params[0] || ''
    if (/^[LR](SHFT|CTRL|ALT|GUI)$/.test(k)) return 'mod'
    if (/^(UP|DOWN|LEFT|RIGHT|PG_UP|PG_DN|HOME|END)$/.test(k)) return 'nav'
    return 'key'
  }
  if (behavior === '&mo' || behavior === '&lt' || behavior === '&to' || behavior === '&tog' || behavior === '&sl') return 'layer'
  if (behavior === '&mt' || behavior === '&sk') return 'holdtap'
  if (behavior === '&caps_word' || behavior === '&key_repeat' || behavior === '&gresc' || behavior === '&kt') return 'word'
  if (behavior === '&bt' || behavior === '&out') return 'bt'
  if (behavior === '&ext_power') return 'power'
  if (behavior === '&rgb_ug' || behavior === '&bl') return 'light'
  if (behavior === '&mmv' || behavior === '&msc' || behavior === '&mkp') return 'mouse'
  return 'key'
}
