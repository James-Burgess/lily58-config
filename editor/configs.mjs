// Named keymap configs for the unified editor.
//
// Each entry maps a stable slug to the files that make up one keymap. The
// editor shows these as "<name> — <board>" and routes each to the right
// board editor (Lily58 ZMK or Corne QMK).

export const CONFIGS = [
  {
    slug: 'lily-jim',
    board: 'lily58',
    name: 'jim',
    title: 'jim — Lily58',
    files: {
      keymap: 'config/lily58.keymap',
      conf: 'config/lily58.conf',
      layout: 'config/lily58.json',
    },
  },
  {
    slug: 'lily-deepseek',
    board: 'lily58',
    name: 'deepseek',
    title: 'deepseek — Lily58',
    files: {
      keymap: 'config/lily58.deepseek.keymap',
      conf: 'config/lily58.conf',
      layout: 'config/lily58.json',
    },
  },
  {
    slug: 'corne-jim',
    board: 'corne',
    name: 'jim',
    title: 'jim — Corne',
    files: {
      keymap: 'config/corne/keymap.c',
    },
  },
]

export function getConfig(slug) {
  return CONFIGS.find((c) => c.slug === slug)
}

// Per-board write guards: reject a payload that doesn't look like the right
// format, so a bad save can't clobber the wrong kind of file.
export const KEYMAP_GUARDS = {
  lily58: (t) => t.includes('zmk,keymap'),
  corne: (t) => t.includes('keymaps[') && t.includes('MATRIX_ROWS'),
}

export const CONF_GUARD = (t) => /CONFIG_[A-Z0-9_]+/i.test(t)
export const LAYOUT_GUARD = (t) => t.trim().startsWith('{') && t.includes('layouts')
