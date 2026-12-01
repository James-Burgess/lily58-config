# Lily58 (ZMK)

A 58-key split columnar-staggered keyboard running [ZMK](https://zmk.dev/) on
two **nice!nano v2** (nRF52840) controllers, used wirelessly over Bluetooth.

![picture](assets/image.jpg)

## Keymap

![keymap](assets/keymap.png)

[Editable SVG](assets/keymap.svg) — the diagram follows the actual `bindings`
in `config/lily58.keymap`.

## Edit the keymap offline

A tiny local editor lives in `editor/` (zero dependencies, no network, no build
step):

```sh
node editor/server.mjs
# open http://127.0.0.1:8787
```

- Every layer at once on the real staggered Lily58 shape.
- Click a key to change its behavior, with a live keycap preview and quick-pick
  keycodes.
- The encoder row under each layer sets the clockwise / counter-clockwise action.
- **Settings** edits `config/lily58.conf`; **Layout** edits the ZMK Studio JSON.
- One **Save** writes all three files. `Ctrl`/`Cmd` + `Z` undoes keymap edits.

See [`editor/README.md`](editor/README.md).

## Build firmware locally (Docker)

Everything runs in a container — no GitHub required, and fully offline after the
first image build.

```sh
./scripts/build-firmware.sh            # all: left, right, settings_reset
./scripts/build-firmware.sh left       # just the left half
./scripts/build-firmware.sh right      # just the right half
./scripts/build-firmware.sh settings_reset
```

UF2 files are written to `.build/firmware/`.

How it works:

- `Dockerfile` starts from the official `zmkfirmware/zmk-build-arm` toolchain and
  vendors ZMK + Zephyr + every west module at image-build time.
- `docker-compose.yml` mounts `config/` (so keymap edits are picked up live) and
  `.build/firmware/` (where the UF2s land).
- `scripts/docker-build.sh` reads the matrix from `build.yaml` and runs
  `west build` for each shield, copying `zephyr/zmk.uf2` out.

The first `docker compose build` downloads the toolchain and ZMK sources. After
that, firmware builds work offline. Re-run `docker compose build` only if
`config/west.yml` (the ZMK manifest) changes.

### Flash

Double-tap reset on one half so a `NICENANO` drive mounts, then copy the matching
UF2:

- `lily58_left-*.uf2` → left half
- `lily58_right-*.uf2` → right half

`settings_reset-*.uf2` clears Bluetooth bonds and split pairing. Flash it to
both halves, then re-flash the normal firmware and re-pair.

### GitHub Actions (alternative)

`.github/workflows/build.yml` builds the same matrix on every push. Download the
`firmware` artifact and unzip it into `.build/firmware/`.
