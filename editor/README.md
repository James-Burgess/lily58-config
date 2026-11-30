# Lily58 keymap editor (local, standalone)

A tiny, dependency-free editor for this repo's `config/lily58.keymap`.
No GitHub, no internet, no build step — just Node (18+).

## Run

```sh
node editor/server.mjs
```

Then open **http://127.0.0.1:8787**.

- **Click a key** to edit its binding (pick a behavior + params, or use a raw
  binding for anything not listed).
- **Save** writes straight back to `config/lily58.keymap`.
- **Download .keymap** saves a copy elsewhere.
- Tabs switch layers; **Show all layers** stacks them.

## What it touches

Only the `bindings = <...>;` region of each layer block. Includes, comments,
`sensor-bindings`, and the rest of the devicetree are preserved byte-for-byte.

## How it works

| File | Role |
|---|---|
| `server.mjs` | Zero-dep Node HTTP server. Serves `public/` and exposes `GET/POST /api/keymap` + `GET /api/layout`. Binds to loopback only. |
| `public/keymap.mjs` | Pure parse/serialize of the ZMK keymap (no DOM). |
| `public/app.js` | Renders the board from `config/lily58.json` and handles editing. |
| `public/index.html`, `public/style.css` | The UI. |

## Notes

- Reads `config/lily58.keymap` and `config/lily58.json`.
- `PORT` env var overrides the default `8787`; `HOST` overrides `127.0.0.1`.
- After saving, review `git diff config/lily58.keymap` before committing.
