#!/usr/bin/env bash
#
# Build the Corne (crkbd/rev1) QMK firmware from a *fresh upstream* checkout.
#
# Layer 2 (build). There is no fork and no committed duplicate keymap:
#   - QMK is downloaded straight from qmk/qmk_firmware (shallow, latest master).
#   - The keymap lives ONLY in ../config/corne and is overlaid into the tree
#     at build time.
#
#   ./build/corne.sh
#
# Output: .build/corne/crkbd_rev1_jim.hex
#
# Env overrides:
#   QMK_CACHE   where the QMK checkout lives (default .cache/qmk)
#   QMK_REPO    upstream URL (default https://github.com/qmk/qmk_firmware.git)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
QMK_CACHE="${QMK_CACHE:-$ROOT/.cache/qmk}"
QMK_REPO="${QMK_REPO:-https://github.com/qmk/qmk_firmware.git}"
KEYMAP_SRC="$ROOT/config/corne"
KEYMAP_DST="keyboards/crkbd/keymaps/jim"
ARTIFACT_DIR="$ROOT/.build/corne"

cd "$ROOT"

# 1) Fetch the latest QMK directly from upstream (shallow clone, no fork).
if [ -d "$QMK_CACHE/.git" ]; then
    echo "==> Updating QMK to latest upstream master"
    git -C "$QMK_CACHE" fetch --depth 1 origin master
    git -C "$QMK_CACHE" reset --hard origin/master
else
    echo "==> Cloning QMK (shallow, latest) from upstream"
    git clone --depth 1 "$QMK_REPO" "$QMK_CACHE"
fi

# 2) Initialize the AVR submodules this keyboard needs.
git -C "$QMK_CACHE" submodule update --init --depth 1 lib/lufa lib/printf

# 3) Overlay the keymap (source of truth is config/corne).
echo "==> Overlaying keymap -> $KEYMAP_DST"
rm -rf "$QMK_CACHE/$KEYMAP_DST"
mkdir -p "$QMK_CACHE/$KEYMAP_DST"
cp -R "$KEYMAP_SRC/." "$QMK_CACHE/$KEYMAP_DST/"

# 4) Compile.
echo "==> Compiling crkbd/rev1:jim"
( cd "$QMK_CACHE" && qmk compile -kb crkbd/rev1 -km jim )

# 5) Collect the artifact.
mkdir -p "$ARTIFACT_DIR"
for hex in "$QMK_CACHE/crkbd_rev1_jim.hex" "$QMK_CACHE/.build/crkbd_rev1_jim.hex"; do
    if [ -f "$hex" ]; then
        cp "$hex" "$ARTIFACT_DIR/"
        echo "==> Wrote $ARTIFACT_DIR/crkbd_rev1_jim.hex"
        exit 0
    fi
done

echo "!! build finished but no .hex was produced" >&2
exit 1
