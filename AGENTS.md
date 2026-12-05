## Repo layers

This repo manages two split keyboards across three layers:

| Layer | Purpose | Where |
|---|---|---|
| **manage** | keymaps + board config (source of truth) | `config/` |
| **build** | fetch toolchains, compile firmware | `build/` |
| **flash** | write firmware to the boards | `flash/` |

### Repo layout

```
.
├── config/                    # LAYER 1 — manage (source of truth)
│   ├── lily58/                #   Lily58 keymap variants (ZMK)
│   │   ├── v1/
│   │   │   ├── lily58.keymap
│   │   │   ├── lily58.conf
│   │   │   ├── lily58.json
│   │   │   └── west.yml       #   pins the ZMK version
│   │   └── v2/
│   │       ├── lily58.keymap
│   │       ├── lily58.conf
│   │       ├── lily58.json
│   │       └── west.yaml
│   └── corne/                 #   Corne keymap variants (QMK)
│       └── v1/
│           ├── keymap.c
│           ├── config.h
│           ├── rules.mk
│           └── dev_files/     #   old JSON exports + artwork
├── build/                     # LAYER 2 — build
│   ├── build.sh               #   orchestrator (corne | lily58 | all)
│   ├── corne.sh               #   fetch QMK upstream + overlay keymap + compile
│   ├── lily58.sh              #   one-command Docker ZMK build
│   └── docker-build.sh        #   west build matrix driver (in-container)
├── flash/                     # LAYER 3 — flash
│   ├── corne.sh               #   DFU (Elite-C) + Caterina (Pro Micro)
│   └── lily58.py              #   guided ZMK UF2 flasher
├── editor/                    # unified local editor (Lily58 ZMK + Corne QMK)
│   ├── server.mjs
│   ├── configs.mjs
│   ├── landing.html
│   ├── public/                #   Lily58 editor frontend
│   ├── corne/                 #   Corne editor frontend + legacy server
│   └── test/
├── docs/                      # troubleshooting notes
├── assets/                    # board photo + keymap diagrams
├── Dockerfile                 # offline ZMK builder
├── docker-compose.yml         # mounts config/ + build cache
├── build.yaml                 # ZMK board+shield matrix
├── .build/                    # generated firmware output
├── .cache/                    # cached upstream sources
├── README.md
└── AGENTS.md
```
