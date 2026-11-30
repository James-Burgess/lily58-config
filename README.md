# Lily58 (ZMK)

A 58-key split columnar-staggered keyboard running [ZMK](https://zmk.dev/) on two
**nice!nano v2** (nRF52840) controllers, used wirelessly over Bluetooth.
![picture](assets/image.jpg)
# Keymap

![keymap](assets/keymap.png)

[Editable SVG](keymap.svg) — the diagrams below follow the actual `bindings` in
`config/lily58.keymap`

# Build & flash model
## editing the keymap



## Making changes
`.github/workflows/build.yml`, drives the CI build.
Push a commit to trigger a build; 
download the `firmware` artifact, 
unzip to `.build/firmware/` (gitignored).

## Commands

```sh
python3 scripts/flash.py --status       # detect drives / boards
python3 scripts/flash.py                # guided flash (left -> right -> key test)
python3 scripts/flash.py --side left    # flash one half
```


# TODO
- No local build is set up. need to set up a docker image to build the code outside of github
```sh
west build -d build/left  -b nice_nano//zmk -- -DSHIELD=lily58_left
west build -d build/right -b nice_nano//zmk -- -DSHIELD=lily58_right
```


