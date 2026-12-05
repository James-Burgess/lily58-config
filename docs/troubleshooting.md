#### Manual `west build`

```sh
west build -d build/left  -b nice_nano//zmk -- -DSHIELD=lily58_left
west build -d build/right -b nice_nano//zmk -- -DSHIELD=lily58_right
```

> Board id note: current ZMK uses `nice_nano//zmk` (nice!nano v2). ZMK ≤ v0.3
> used the older name `nice_nano_v2`.


#### Resetting settings / re-pairing

If the halves stop talking after a big update, flash `settings_reset` first, then
re-flash the firmware and re-pair:

1. Double-tap reset and copy the `settings_reset` UF2.
2. Re-flash the normal firmware.
3. Re-pair Bluetooth, and re-establish the pairing between the two halves.

#### missing qmk firmware
There is **no fork and no committed duplicate keymap**: the build layer pulls
QMK straight from upstream and overlays `config/corne/` into it at build time.



