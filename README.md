# Lily58 (ZMK)

A 58-key split columnar-staggered keyboard running [ZMK](https://zmk.dev/) on two
**nice!nano v2** (nRF52840) controllers, used wirelessly over Bluetooth.

![picture](assets/image.jpg)

## Keymap

![keymap](assets/keymap.png)

[Editable SVG](assets/keymap.svg) — the diagram follows the actual `bindings`
in `config/lily58.keymap` (the ASCII comment blocks in that file are slightly
out of date and should not be trusted over the `bindings`).

- **Default (layer 0)** — base QWERTY.
- **Lower (layer 1)** — hold `LOWER` (right thumb): Bluetooth profiles, F1–F12,
  symbols, external-power controls.
- **Raise (layer 2)** — hold `RAISE` (left thumb): number row, F1–F12, arrows,
  symbols.
- **Encoder** (optional) — volume up / down (see [Options](#options)).

## Everyday use

- The **left half is the central** (connects to the computer); the right half
  connects to the left over Bluetooth.
- **Pairing / profiles:** hold `LOWER`, then tap `BT1`–`BT5` to switch between up
  to five paired devices. `BT_CLR` clears the current profile slot.
- **Reset:** a single press restarts the firmware; a **double-tap** enters the
  bootloader (used for flashing).
- **Charging:** each nice!nano charges its LiPo over its USB-C port.

## Repo layout

```
.
├── .github/workflows/build.yml   # GitHub Actions build
├── build.yaml                    # which board+shield combos to build
├── Dockerfile                    # offline firmware builder
├── docker-compose.yml            # mounts config/ + build cache
├── assets/                       # keymap diagram (PNG + editable SVG)
├── editor/                       # local keymap editor (see below)
├── scripts/
│   ├── build-firmware.sh         # one-command Docker build
│   ├── docker-build.sh           # west build matrix driver
│   └── flash.py                  # guided CLI flasher
└── config/
    ├── lily58.keymap             # keymap (edit this for keys/layers)
    ├── lily58.conf               # ZMK Kconfig options
    ├── lily58.json               # physical layout (used by ZMK Studio)
    └── west.yml                  # pins the ZMK version
```

## Edit the keymap offline

A tiny local editor lives in `editor/` (zero dependencies, no network, no build
step):

```sh
node editor/server.mjs
# open http://127.0.0.1:8787
```

- Every layer at once on the real staggered Lily58 shape.
- Click a key to change its behavior, with a live keycap preview and a searchable
  keycode grid that shows each key's Shift symbol.
- The encoder row under each layer sets the clockwise / counter-clockwise action.
- **Settings** edits `config/lily58.conf`; **Layout** edits the ZMK Studio JSON.
- One **Save** writes all three files. `Ctrl`/`Cmd` + `Z` undoes keymap edits.

See [`editor/README.md`](editor/README.md).

## Making changes

**Keymap** — edit `config/lily58.keymap` (or use the editor above). Layers are
`default_layer` (0), `lower_layer` (1) and `raise_layer` (2). Common bindings:

| Binding | Meaning |
|---|---|
| `&kp X` | press key `X` (e.g. `&kp A`, `&kp LSHFT`) |
| `&mo N` | hold to activate layer `N` |
| `&trans` | transparent — falls through to the layer below |
| `&bt BT_SEL N` / `&bt BT_CLR` | select / clear Bluetooth profile |
| `&ext_power EP_ON` / `EP_OFF` / `EP_TOG` | battery / ext-power control |

**Options** — `config/lily58.conf`:

- Uncomment `CONFIG_EC11=y` (and `CONFIG_EC11_TRIGGER_GLOBAL_THREAD=y`) to enable
  the encoder. The volume `sensor-bindings` are already present in the keymap.
- `CONFIG_ZMK_DISPLAY=y` enables the OLED display.

**Builds** — `build.yaml` lists each `board` + `shield` pair. Add or remove lines
here to change what gets built (left, right, and a `settings_reset` image).

**ZMK version** — `config/west.yml` → `revision:`. It currently tracks `main`
(latest). Pin it to a tag (e.g. `v0.3.0`) for a stable release.

## Building & flashing

### Locally with Docker (recommended, offline)

Everything runs in a container — no GitHub required, and fully offline after the
first image build.

```sh
./scripts/build-firmware.sh            # all: left, right, settings_reset
./scripts/build-firmware.sh left       # just the left half
./scripts/build-firmware.sh right      # just the right half
```

UF2 files are written to `.build/firmware/`. The first `docker compose build`
downloads the toolchain and ZMK sources; after that, builds work offline. Re-run
`docker compose build` only if `config/west.yml` changes.

### Via GitHub Actions (alternative)

1. Push your change (or merge the PR). The workflow builds `lily58_left`,
   `lily58_right` and `settings_reset`.
2. Open the Actions run and download the `firmware` artifact.
3. Unzip it — it contains one UF2 per side.

### Manual `west build`

```sh
west build -d build/left  -b nice_nano//zmk -- -DSHIELD=lily58_left
west build -d build/right -b nice_nano//zmk -- -DSHIELD=lily58_right
```

> Board id note: current ZMK uses `nice_nano//zmk` (nice!nano v2). ZMK ≤ v0.3
> used the older name `nice_nano_v2`.

### Flashing

**Double-tap reset** on one half → a `NICENANO` drive mounts. Copy the matching
UF2 onto the drive (left file → left half, right file → right half). It flashes
and resets automatically. Repeat for the other half.

A guided CLI flasher handles the timing and macOS quirks for you (plain writes,
no `cp` xattr errors), flashes each half one at a time, and verifies the reboot:

```sh
python3 scripts/flash.py                 # walkthrough (left -> right -> key test)
python3 scripts/flash.py --side left     # flash only one half
python3 scripts/flash.py --status        # detect drives / boards
```

Point it at your firmware with `--firmware-dir` (default `.build/firmware`).

## Resetting settings / re-pairing

If the halves stop talking after a big update, flash `settings_reset` first, then
re-flash the firmware and re-pair:

1. Double-tap reset and copy the `settings_reset` UF2.
2. Re-flash the normal firmware.
3. Re-pair Bluetooth, and re-establish the pairing between the two halves.
