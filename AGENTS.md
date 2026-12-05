## Repo layers

This repo manages two split keyboards across three layers:

| Layer | Purpose | Where |
|---|---|---|
| **manage** | keymaps + board config (source of truth) | `config/` |
| **build** | fetch toolchains, compile firmware | `keys/build.py` + `docker/` |
| **flash** | write firmware to the boards | `keys/flash.py` + `keys/detect.py` |

`keys/` is one Python package that owns all three layers and serves the web
editor. Every action is a plain function called by both the CLI and the API
(`python3 -m keys …`), so there is one flow to read.

## Layout

```
config/                    LAYER 1 — manage (source of truth)
  lily58/west.yml          ZMK version for the board (per board, not per variant)
  lily58/_template/        optional shared defaults for Lily58 variants
  lily58/<variant>/        one Lily58 keymap (.keymap, optional .conf/.json)
  corne/<variant>/         one Corne keymap (keymap.c)

keys/                      the backend (Python, no build step)
  boards.py                board registry: targets, firmware type, editor mount
  configs.py               discover variants from config/
  build.py                 compile firmware (ZMK in Docker, QMK from upstream)
  flash.py                 flash a board, one target at a time
  detect.py                macOS USB / drive / serial detection
  firmware.py              .build/firmware manifest + stale check
  jobs.py                  long-running job with streamed events (SSE / CLI)
  status.py                connected hardware + firmware state
  web.py                   FastAPI server + static editor
  console.py               CLI output for job events

docker/                    ZMK toolchain image (one per ZMK board)
  Dockerfile
  zmk-build.py             container entrypoint

editor/                    web clients (static, no build step)
  landing.html
  shared/                  everything both editors share: shell.mjs (sidebar,
                           header, board, layers, undo, firmware view), ui.mjs,
                           editor.css, theme.css, firmware panel, config bar
  public/                  Lily58 (ZMK): keymap parser, behaviors, key inspector
  corne/public/            Corne (QMK): keymap.c parser, keycodes, key inspector
  test/                    keymap parser tests

.build/firmware/           built images, <board>/<variant>/ + manifest.json
.cache/qmk/                cached upstream QMK checkout
```

## Commands

```
make serve                         # web editor on http://127.0.0.1:8787
make status                        # what is connected, what is built
make test                          # parser tests + python tests

python3 -m keys configs
python3 -m keys build lily58-v2
python3 -m keys flash lily58-v2
```

## Extending

- **New keymap variant:** add `config/<board>/<name>/` with a keymap file.
- **New ZMK board:** add a `Board` in `keys/boards.py` and a `config/<board>/west.yml`.
- **A board's own ZMK shield (future PCB):** keep the shield sources under
  `config/<board>/zmk/` and mount them into the container as
  `-DZMK_EXTRA_MODULES` (extend `Zmk` / `docker/zmk-build.py`).
