# Corne editor (local, standalone)

A tiny, dependency-free editor for this repo's Corne (QMK) keymap. No GitHub, no
internet, no build step — just Node (18+).

## Run

```sh
node editor/corne/server.mjs          # standalone Corne editor
# or: node editor/server.mjs          # unified editor for both boards (preferred)
```

Then open **http://127.0.0.1:8788** (or **:8787** for the unified server).
The standalone server discovers every `config/corne/<variant>/keymap.c`.

## What it does

- Renders all four layers (QWERTY / LOWER / RAISE / ADJUST) on the real Corne
  3×6+3 staggered shape.
- Click any key to change it: a searchable keycode grid (letters, numbers,
  F-keys, punctuation, navigation, modifiers, media, RGB Matrix, boot), layer
  functions (`MO` / `TG` / `TO` / `TT` / `OSL` / `LT`), plus a raw input for any
  keycode. Each keycap shows its **Shift symbol** in the corner.
- **Save** writes back to the variant's `keymap.c` (default: the first
  `config/corne/<variant>/`). `Ctrl`/`Cmd` + `Z` / `Shift` + `Z` undo and redo.

## What it touches

Only the `keymaps[][MATRIX_ROWS][MATRIX_COLS] = { ... };` array. The rest of the
file — the `enum layer_names`, the OLED keylog, `layer_state_set_user` (tri-layer
ADJUST) and `process_record_user` — is preserved byte-for-byte.

## How it works

| File | Role |
|---|---|
| `server.mjs` | Zero-dep Node HTTP server. Serves `public/` and exposes read/write for any discovered `config/corne/<variant>/keymap.c`. Loopback only. |
| `public/parser.mjs` | Pure parse/serialize of the `keymaps[]` array (no DOM). |
| `public/keycodes.mjs` | QMK keycode metadata: labels, Shift map, candidate list, layer functions. |
| `public/layout.mjs` | Corne 3×6+3 key geometry (columnar stagger). |
| `public/app.js` | App shell: state, rendering, key dialog, save, undo/redo. |
| `public/index.html`, `public/style.css` | The UI. |

## Notes

- `PORT` / `HOST` env vars override the defaults (`8788`, `127.0.0.1`).
- After saving, review `git diff config/corne/` before committing, then
  rebuild with `./build/corne.sh` and flash with `./flash/corne.sh`.
- The editor does not manage `config.h` / `rules.mk` — edit those directly in
  the variant folder (or a shared `config/corne/_template/`).
