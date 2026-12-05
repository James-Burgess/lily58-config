# Jimmys Keys.

Manage, build and flash the configs for my Lily58 (ZMK) and Corne (QMK).

## The boards

### Lily58 (wireless)

A 58-key split columnar-staggered keyboard running [ZMK](https://zmk.dev/) on two
**nice!nano v2** (nRF52840) controllers, used wirelessly over Bluetooth.

![picture](assets/image.jpg)

### Corne (wired)

A 42-key (3×6+3) split keyboard running [QMK](https://qmk.firmware/) on two
**ATmega32U4** controllers — an Elite-C (left) and an Arduino Pro Micro (right),
used wired over USB + TRRS and OLED screens.

## The editor

One local web app edits every keymap and walks through building and flashing it.
No network, no GitHub, no build step for the UI.

```sh
python3 -m keys            # http://127.0.0.1:8787
```

![The keymap editor](docs/editor.png)

The editor saves straight into `config/`. Its **Firmware** view builds the
selected config and guides the flash one half at a time, waiting for each board
to show up and confirming it came back.

## The command line

The same Python package drives everything the editor does:

```sh
python3 -m keys configs                 # list every keymap variant
python3 -m keys status                  # what is connected, what is built
python3 -m keys build lily58-v2         # compile firmware
python3 -m keys build lily58-v2 left    # just one image
python3 -m keys flash lily58-v2         # walk through flashing (left, then right)
python3 -m keys flash lily58-v2 right   # just one half
python3 -m keys flash lily58-v2 --reset # include the settings-reset image
```

`make serve`, `make status`, `make test` are shortcuts for the same.

## Adding a keymap

One folder is one variant. Add it and it appears everywhere (editor, build,
flash) with no registry to edit:

```sh
mkdir config/lily58/v3
cp config/lily58/v2/lily58.keymap config/lily58/v3/
```

- **Lily58:** any `*.keymap` works. Optional `lily58.conf` / `lily58.json` in
  the variant override the board defaults in `config/lily58/_template/`. The
  ZMK version is pinned once per board in `config/lily58/west.yml`.
- **Corne:** the keymap must be named `keymap.c`. `config/corne/v1/dev_files/`
  holds reference material and is not copied into a build.

Folders starting with `_` or `.` are ignored.

## Layout

```
config/                  keymaps + board config (the source of truth)
  lily58/west.yml        ZMK version for the board
  lily58/<variant>/      a Lily58 keymap (.keymap, optional .conf/.json)
  corne/<variant>/       a Corne keymap (keymap.c)
keys/                    the Python backend (build, flash, detect, web)
docker/                  the ZMK toolchain image (one per ZMK board)
editor/                  the web clients (shared panel + per-board editors)
.build/firmware/         built images, one folder per board/variant + manifest
.cache/                  cached upstream sources (QMK, …)
```

## Notes

- Lily58 builds run in Docker. The first build fetches the ZMK toolchain and
  sources; later builds are offline and incremental. `config/lily58/west.yml`
  pins the ZMK version.
- The Corne build clones QMK upstream (shallow, cached in `.cache/qmk/`) and
  overlays the variant into it — the keymap lives only in `config/`.
- Flashing is macOS-only (USB detection). The Corne left half is the USB
  master: keep the **left** half on USB and connect the halves with the TRRS
  cable. The left half (Elite-C, DFU) needs a physical reset double-tap; the
  right half (Pro Micro, Caterina) reboots over USB.
- See `docs/troubleshooting.md` for reset / pairing notes.
