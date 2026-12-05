# Keymap editor (unified, local, standalone)

One dependency-free editor server for **both** boards. No GitHub, no internet, no
build step — just Node (18+).

## Run

```sh
node editor/server.mjs
```

Then open **http://127.0.0.1:8787**.

## Named configs

The landing page lists every named keymap config in `config/`, each routed to
the right board editor:

| Config | Board | Firmware | File |
|---|---|---|---|
| `jim — Lily58` | Lily58 | ZMK | `config/lily58.keymap` |
| `deepseek — Lily58` | Lily58 | ZMK | `config/lily58.deepseek.keymap` |
| `jim — Corne` | Corne | QMK | `config/corne/keymap.c` |

The list is defined in `editor/configs.mjs`. Add a keymap file and a
`configs.mjs` entry to make it editable — no frontend changes needed.

## Key editing

Clicking a key opens the **inspector** — a half-screen panel on the right (it
replaces the old modal). It exposes the **entire ZMK stack**:

- **Every built-in behavior**, grouped and explained: key press, layer-tap,
  mod-tap, momentary/to/toggle/sticky layers, one-shot sticky key, Caps Word,
  key repeat, grave-escape, key toggle, Bluetooth, output select, external
  power, soft off, bootloader/reset, RGB underglow, backlight, mouse
  move/scroll/click, transparent, no-op, and a raw "custom" field.
- **Every canonical keycode**, grouped and searchable — letters, numbers,
  F1–F24, modifiers, editing/nav, all punctuation, keypad, media/consumer,
  system, and mouse codes. Each keycap shows its main symbol, its Shift symbol
  in the corner (toggleable), and the raw ZMK code underneath.
- A live keycap preview and a plain-English explanation for the selected
  behavior.

A plain number is just the number: pick `1`–`0` from the Numbers group and the
key types the number (the corner `!` is only what *Shift* would produce, not
part of the binding).

## Routes

| Route | Purpose |
|---|---|
| `/` | landing page — pick a config |
| `/lily/?config=<slug>` | Lily58 (ZMK) editor — keymap / encoder / settings / layout |
| `/corne/?config=<slug>` | Corne (QMK) editor — keymap |
| `GET /api/configs` | list of named configs |
| `GET/POST /api/{keymap,conf,layout}?config=<slug>` | read/write one config's file |

## Structure

```
editor/
├── server.mjs        # unified HTTP server (landing + both editors + API)
├── configs.mjs       # named-config registry + write guards
├── landing.html      # config picker
├── public/           # Lily58 (ZMK) editor UI
└── corne/public/     # Corne (QMK) editor UI
```

## Notes

- `PORT` env var overrides `8787`; `HOST` overrides `127.0.0.1`.
- The Lily58 `deepseek` variant shares `lily58.conf` / `lily58.json` with `jim`
  (those are board-level settings, not keymap-level) — so editing "Settings" or
  "Layout" in either lily config touches the same files.
- After saving, review `git diff config/` before committing. The Lily58 editors
  do not cover `behaviors.dtsi`/macros/combos in `configs.mjs` — edit those in
  the raw keymap if needed.
- To **build/flash** a specific variant: `build/lily58.sh` builds whatever is in
  `config/lily58.keymap`. To build the `deepseek` variant, copy it over that
  path first (or wire a variant flag into the build — TODO).
