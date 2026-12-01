# Lily58 editor (local, standalone)

A tiny, dependency-free editor for this repo's ZMK config. No GitHub, no
internet, no build step — just Node (18+).

## Run

```sh
node editor/server.mjs
```

Then open **http://127.0.0.1:8787**.

## Views

- **Keymap** — every layer at once, drawn with the real staggered Lily58 shape
  (positions from `assets/keymap.svg`). Click a key to edit its binding; keycaps
  show the shifted symbol for `&kp` keys. Color-coded by behavior, with a legend.
  Each layer header has a **✕** to remove the layer; **+ Add layer** at the bottom
  appends a new (transparent) layer.
- **Encoder** — the row under each layer edits `sensor-bindings`: behavior plus
  the clockwise / counter-clockwise keycodes.
- **Settings** — `config/lily58.conf`, with toggles for the OLED display, encoder,
  sleep, pointing, HID indicators and Bluetooth TX power, numeric idle/sleep
  timeouts, plus a raw editor for any other Kconfig.
- **Layout** — `config/lily58.json`, raw.

A single **Save** writes all three files. `Ctrl`/`Cmd` + `Z` and
`Ctrl`/`Cmd` + `Shift` + `Z` undo and redo. The `?` button opens a quick guide.

## Key editing

The key dialog is a large, two-part view: a live keycap preview, a visual
behavior picker (pills with a one-line description each), and structured
parameters per behavior. For key press and layer-tap, a searchable keycap grid
shows every key with its **Shift symbol in the corner** (e.g. `1` → `!`,
`;` → `:`), so you can see what Shift produces before choosing. Hover any
control for a plain-English tooltip.

## What it touches

Only the `bindings = <...>;` and `sensor-bindings = <...>;` regions of each layer
block in the keymap. Includes, comments and the rest of the devicetree are
preserved byte-for-byte.

## How it works

| File | Role |
|---|---|
| `server.mjs` | Zero-dep Node HTTP server. Serves `public/` and exposes read/write for `config/lily58.{keymap,conf,json}`. Binds to loopback only. |
| `public/keymap.mjs` | Pure parse/serialize of the ZMK keymap (bindings + sensor-bindings, no DOM). |
| `public/keys.mjs` | Key metadata & pure helpers: labels, the Shift map, keycode groups, behaviors, `labelFor`/`kind`. |
| `public/ui.mjs` | `h()` hyperscript helper + reusable components (tooltips, overlays, the keycode keycap picker). |
| `public/editors.mjs` | The key / encoder / help dialogs, built from `ui.mjs` components. |
| `public/app.js` | App shell: board geometry, state, rendering, settings, save, undo. |
| `public/index.html`, `public/style.css` | The UI. |

## Notes

- `PORT` env var overrides the default `8787`; `HOST` overrides `127.0.0.1`.
- After saving, review `git diff config/` before committing.
- The editor does not cover `behaviors.dtsi` (macros/combos) — edit those in the
  raw keymap via git if needed.
