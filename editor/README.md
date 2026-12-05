# Keymap editor (unified, local, standalone)

One dependency-free editor server for **both** boards. No GitHub, no internet, no
build step — just Node (18+).

## Run

```sh
node editor/server.mjs
```

Then open **http://127.0.0.1:8787**.

## Config discovery

The editor discovers every variant folder under `config/` at startup — there is
no config registry to keep in sync. One folder = one editable keymap:

```
config/
├── lily58/                 # board folder
│   ├── _template/          # optional shared defaults for the board
│   │   ├── lily58.conf
│   │   └── lily58.json
│   ├── v1/                 # variant folder
│   │   ├── lily58.keymap   # required (any *.keymap works)
│   │   ├── lily58.conf     # optional, falls back to _template/
│   │   └── lily58.json     # optional, falls back to _template/
│   └── v2/
│       └── lily58.keymap
└── corne/
    ├── _template/          # optional
    │   ├── config.h
    │   └── rules.mk
    └── v1/
        └── keymap.c        # required
```

Rules:

- Board folders are defined in `editor/configs.mjs` (`lily58`, `corne`).
- Every non-hidden, non-underscore subfolder becomes a config named
  `<board>-<folder>` (e.g. `lily58-v2`).
- Hidden (`.foo`) and `_template` folders are skipped.
- Lily58 variants need a `*.keymap`; Corne variants need `keymap.c`.
- Optional files are looked up in the variant, then `config/<board>/_template/`,
  then `config/<board>/`.
- Add a variant by creating the folder and keymap, then restart the server. The
  landing page and both editors pick it up automatically.

Current examples: `lily58-v1`, `lily58-v2`, `corne-v1`.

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
| `/` | landing page — pick a config, grouped by board |
| `/lily/?config=<slug>` | Lily58 (ZMK) editor — keymap / encoder / settings / layout |
| `/corne/?config=<slug>` | Corne (QMK) editor — keymap |
| `GET /api/configs` | discovered configs, their files, and per-board defaults |
| `GET/POST /api/{keymap,conf,layout}?config=<slug>` | read/write one config's file |

`/lily/` and `/corne/` without a `?config=` redirect to the first discovered
variant for that board.

## Structure

```
editor/
├── server.mjs        # unified HTTP server (landing + both editors + API)
├── configs.mjs       # discovery rules + write guards
├── landing.html      # config picker, grouped by board
├── public/           # Lily58 (ZMK) editor UI
├── corne/
│   ├── server.mjs    # standalone Corne server (optional; unified one is preferred)
│   └── public/       # Corne (QMK) editor UI
└── test/             # parser + discovery tests (fixtures are stable, not live configs)
```

Run tests with `node --test editor/test/*.test.mjs`.

## Notes

- `PORT` env var overrides `8787`; `HOST` overrides `127.0.0.1`.
- Settings/layout are optional: if a Lily58 variant has neither its own `conf`
  nor `json`, the board `_template/` copy (if present) is edited instead, so
  every variant sharing a template shares those files. Tabs for missing files
  are hidden.
- After saving, review `git diff config/` before committing.
- To build a specific variant, the build scripts still expect one keymap at a
  fixed path — point them at `config/<board>/<variant>/` (or select the variant
  there) before building.
