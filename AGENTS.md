## Building & flashing

### Locally with Docker (recommended)

Builds run in a container, so no GitHub is needed and they work offline after the
first image build.

```sh
./scripts/build-firmware.sh            # all: left, right, settings_reset
./scripts/build-firmware.sh left       # only the left half
./scripts/build-firmware.sh right      # only the right half
```

UF2s are written to `.build/firmware/`. The `Dockerfile` vendors ZMK + Zephyr at
image-build time; `docker-compose.yml` mounts `config/` so keymap edits are picked
up live. Re-run `docker compose build` only if `config/west.yml` changes.

### Via GitHub Actions (alternative)

1. Push your change (or merge the PR). The workflow builds `lily58_left`,
   `lily58_right` and `settings_reset`.
2. Open the Actions run and download the `firmware` artifact.
3. Unzip it — it contains one UF2 per side.
4. **Double-tap reset** on one half → a `NICENANO` drive mounts.
5. Copy the matching UF2 onto the drive (left file → left half, right file →
   right half). It flashes and resets automatically.
6. Repeat for the other half.

> Board id note: current ZMK uses `nice_nano//zmk` (nice!nano v2). ZMK ≤ v0.3
> used the older name `nice_nano_v2`.

### Using the helper script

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
