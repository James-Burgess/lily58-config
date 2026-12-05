# Keymap editor

A dependency-free web editor for both boards. The Python backend (`keys/`) serves
it and also builds and flashes firmware.

## Run

```sh
python3 -m keys            # http://127.0.0.1:8787
# or: make serve
```

## Config discovery

Variants are discovered from `config/` on every request — no registry to keep in
sync. One folder = one editable keymap:

```
config/
  lily58/
    west.yml            ZMK version for the board
    _template/          optional shared defaults
    v1/
      lily58.keymap     required (any *.keymap works)
      lily58.conf       optional, falls back to _template/
      lily58.json       optional, falls back to _template/
  corne/
    v1/
      keymap.c          required
```

Rules:

- Board rules live in `keys/boards.py`.
- Every non-hidden, non-underscore subfolder is a config named `<board>-<folder>`.
- Lily58 variants need a `*.keymap`; Corne variants need `keymap.c`.
- Add a variant by creating the folder and keymap. No restart, no registry.

## Firmware

The **Firmware** view (Lily58 sidebar / Corne "Firmware" button) shows whether
the built image matches the config on disk, runs a build with a live log, and
walks through flashing one target at a time. The build/flash engines are the
same code the CLI uses (`python3 -m keys build|flash <config>`).

## Tests

```sh
make test
# node --test editor/test/*.test.mjs
# python3 -m pytest -q tests
```
