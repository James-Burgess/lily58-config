# ZMK Editor — Handoff

Status as of commit `c375b61` (Dec 6 2026). Everything below is working
and tested unless marked otherwise.

## What exists

### Backend (`keys/`)

Single Python package, no build step. One engine for CLI and web.

- `keys/boards.py` — board registry (Lily58 ZMK, Corne QMK). Targets, firmware
  type, editor mount, ZMK shields, QMK submodules. Adding a board is a data
  change here + a `config/<board>/` folder.
- `keys/configs.py` — discovers variants from `config/<board>/*` on every call.
  One folder = one config. No registry. `read`/`write` with guards.
- `keys/build.py` — compiles firmware. ZMK runs in Docker (per-board image,
  per-variant build trees). QMK clones upstream, overlays the variant, compiles.
  Writes `.build/firmware/<board>/<variant>/` + `manifest.json` (config digest,
  git head, timestamp).
- `keys/flash.py` — flashes one target at a time. UF2 (mass storage byte
  stream), DFU (dfu-programmer), Caterina (avrdude). macOS-only detection.
- `keys/detect.py` — ioreg USB device detection, `/Volumes` bootloader drive,
  `/dev/cu.usbmodem*` serial ports, dfu-programmer presence. Fast enough to
  poll at 10 Hz.
- `keys/firmware.py` — manifest read/write, `config_digest()`, `status()`,
  `require_ready()` (raises StaleFirmware / LookupError).
- `keys/jobs.py` — long-running job runner. One job at a time. Events stream
  via SSE to the web and via `on_event` callback to the CLI. Cancel kills the
  process tree.
- `keys/web.py` — FastAPI server. Routes: `/api/configs`, `/api/{keymap,conf,layout}`,
  `/api/firmware`, `/api/status`, `/api/build`, `/api/flash`, `/api/jobs/*`,
  static mounts for `/lily`, `/corne`, `/shared`, `/favicon.png`, `/logo.webp`.
  Same-origin guard on state-changing requests. No-cache for ES modules.
- `keys/studio.py` — ZMK Studio protocol: framing (SoF/Esc/EoF), serial
  transport, protobuf messages (core, behaviors, keymap). `find_studio_port()`.
- `keys/studio_pb/` — generated protobuf bindings from `zmk-studio-messages`.
- `keys/console.py` — CLI event renderer + `cli()` runner.
- `keys/status.py` — hardware + firmware snapshot for `python3 -m keys status`.

### Frontend (`editor/`)

Shared everything. No build step.

- `editor/shared/shell.mjs` — `createShell()`: sidebar, header, views, inspector
  panel, status toast, dirty tracking, undo/redo, firmware view, global shortcuts.
  `renderBoard()`, `keyCap()`, `layerBlock()`, `highlightKey()`, `enableDrag()`.
- `editor/shared/inspector.mjs` — `inspectorFrame()`: tabbed inspector with live
  preview, `pills()` single-choice helper.
- `editor/shared/ui.mjs` — `h()`, tooltips, overlays, `dlgLabel`, `selectInput`,
  `openHelp()`.
- `editor/shared/firmware.mjs` — Build/Flash panel: status, build with live log,
  flash walkthrough (wait → detected → wrote → back), SSE re-attach after reload,
  in-page key test.
- `editor/shared/configbar.mjs` — config switcher bar, prepended to every page.
- `editor/shared/editor.css` + `theme.css` — Catppuccin Mocha TUI theme.
- `editor/public/` — Lily58 (ZMK) editor: keymap parser, behaviors, keycode
  groups, key inspector with 6 tabs (keys/layers/hold-tap/system/extras/custom).
- `editor/corne/public/` — Corne (QMK) editor: keymap.c parser, QMK keycodes,
  key inspector.
- `editor/landing.html` — config picker with build state badges + Flash links.

### Firmware config

- `config/lily58/west.yml` — ZMK version (per board, not per variant).
- `config/lily58/v1/lily58.conf` — `CONFIG_ZMK_STUDIO=y`,
  `CONFIG_ZMK_STUDIO_LOCKING=n`.
- `keys/boards.py` — Lily58 has `snippets=("studio-rpc-usb-uart",)` for the
  CDC serial port that ZMK Studio uses.

### Tests

- `tests/test_configs.py` — discovery, guards, defaults.
- `tests/test_firmware.py` — manifest round-trip, stale detection, artifact names.
- `tests/test_build_flash.py` — plan validation, target resolution.
- `editor/test/keymap.test.mjs` — parser round-trip (10 tests).
- `make test` runs both.

## Commands

```sh
make serve                 # web editor on :8787
make status                # connected hardware + firmware state
make test                  # all tests
python3 -m keys configs    # list variants
python3 -m keys build lily58-v2 [left|right|settings_reset]
python3 -m keys flash lily58-v2 [left|right] [--reset] [--stale]
python3 -m keys status [config]
```

## What works

- Config discovery (auto, no registry)
- Keymap editing (both boards, all behaviors, keycodes, layers, encoder)
- Save with guards (refuses wrong content type)
- Build (QMK verified end-to-end; ZMK needs Docker daemon)
- Flash (macOS detection, UF2/DFU/Caterina)
- Firmware staleness (manifest digest vs config digest)
- Shared shell, inspector, drag-and-drop, config bar, theme
- ZMK Studio protocol (framing, transport, protobuf, codegen)

## What's left for ZMK Studio live updates

The hard part: mapping between our editor's string-based behaviors (`&kp Q`,
`&lt 1 BACKSPACE`) and ZMK Studio's numeric behavior IDs + params.

Steps:
1. Build firmware with ZMK_STUDIO enabled (config done, snippet added to build)
2. Connect to the CDC serial port (`find_studio_port()`)
3. Call `list_all_behaviors` + `get_behavior_details` to build an ID→name map
4. Read the keymap from the device (`get_keymap()`)
5. Convert device keymap → our editor format (layer names, binding strings)
6. Push edits: `set_layer_binding(layer_id, key_position, binding)`
7. Persist: `save_changes()`
8. Editor UI: "Connect" button, "Push to keyboard" button, live sync

The framing, transport, and protobuf are done. The behavior mapping is the
piece that needs iteration. Start with a proof-of-concept: connect, read the
keymap, print it.

## Files to read first

- `keys/boards.py` — board registry (add boards here)
- `keys/studio.py` — ZMK Studio protocol (framing, transport, messages)
- `editor/shared/shell.mjs` — editor shell (sidebar, header, views, inspector)
- `editor/shared/inspector.mjs` — inspector frame (tabs, preview, pills)
- `editor/public/app.js` — Lily58 editor (uses shell)
- `editor/corne/public/app.js` — Corne editor (uses shell)
- `AGENTS.md` — repo layout and conventions
MD