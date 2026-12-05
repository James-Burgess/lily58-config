# Corne editor

The Corne (QMK) editor UI. It is served by the unified app:

```sh
python3 -m keys            # http://127.0.0.1:8787/corne/?config=corne-v1
```

Click a key to change it. **Save** writes back to `config/corne/<variant>/keymap.c`.
The **Firmware** button builds the keymap and walks through flashing each half
(Elite-C over DFU, Pro Micro over Caterina) with the same engine as
`python3 -m keys flash corne-v1`.
