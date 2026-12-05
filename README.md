# Jimmys Keys.

Main repo to manage the configs for my lily58-zmk and corne/crkbd-qmk


## The boards

### Lily58 (wireless)

A 58-key split columnar-staggered keyboard running [ZMK](https://zmk.dev/) on two
**nice!nano v2** (nRF52840) controllers, used wirelessly over Bluetooth.

![picture](assets/image.jpg)


### Corne (wired)
A 42-key (3×6+3) split keyboard running [QMK](https://qmk.firmware/) on two
**ATmega32U4** controllers — an Elite-C (left) and an Arduino Pro Micro (right),
used wired over USB + TRRS and OLED SCREENS.


## Development

### The keymap editor 
A single unified editor lives in `editor/` (zero dependencies, no network, no
build step) and covers **both** boards and all named keymap variants:

```sh
node editor/server.mjs
# open http://127.0.0.1:8787
```

#### Adding a keymap

The editor discovers every folder under `config/<board>/` automatically — one
folder is one keymap variant. To add one:

```sh
mkdir config/lily58/v3
cp config/lily58/v2/lily58.keymap config/lily58/v3/
```

Restart `node editor/server.mjs` and the new variant appears on the landing
page.

- **Lily58:** any `*.keymap` works. An optional `lily58.conf` / `lily58.json`
  in the variant overrides shared defaults placed in
  `config/lily58/_template/`.
- **Corne:** the keymap must be named `keymap.c`.

There is no registry file to edit. Folders starting with `_` (like `_template`)
or `.` are ignored.

### Building & flashing boards

> The first `docker compose build` downloads the toolchain and ZMK sources; after that, builds work offline. 
> Re-run `docker compose build` only if `config/west.yml` changes.


#### Lily58
##### Building
Everything runs in a container — no GitHub required, and fully offline after the
first image build.
```sh
./build/build.sh lily58                # or:
./build/lily58.sh                      # all: left, right, settings_reset
./build/lily58.sh left                 # just the left half
./build/lily58.sh right                # just the right half
```

> UF2 files are written to `.build/firmware/`. 

##### Flashing
**Double-tap reset** on one half → a `NICENANO` drive mounts. Copy the matching
UF2 onto the drive (left file → left half, right file → right half). It flashes
and resets automatically. Repeat for the other half.

A guided CLI flasher handles the timing and macOS quirks and flashes each half one at a time, and verifies the reboot:

```sh
python3 flash/lily58.py                 # walkthrough (left -> right -> key test)
python3 flash/lily58.py --side left     # flash only one half
python3 flash/lily58.py --status        # detect drives / boards
```

Point it at your firmware with `--firmware-dir` (default `.build/firmware`).
---

#### Corne (QMK)
##### Building

```sh
./build/build.sh corne                  # or:
./build/corne.sh
```

`build/corne.sh` downloads the latest QMK from upstream (shallow clone, cached in
`.cache/qmk/`), overlays `config/corne/` into `keyboards/crkbd/keymaps/jim/`, and
compiles. The resulting `.hex` lands in `.build/corne/crkbd_rev1_jim.hex`.

##### Flashing

The two halves use **different bootloaders**, so each has its own procedure:

```sh
./flash/corne.sh left    # Elite-C  -> Atmel DFU bootloader (dfu-programmer)
./flash/corne.sh right   # Pro Micro -> Caterina bootloader (avrdude)
```

Each script watches for the bootloader for ~2 minutes, so you can **double-tap
RESET** on the matching half and it will flash automatically.

> The `RESET` keycode (Adjust layer) soft-resets the *right* half only (compiled
> for Caterina). To reflash the left Elite-C, use its physical reset button.

The left half is the USB master. Keep only the **left** half in USB and connect
the two halves with the TRRS cable.
