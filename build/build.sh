#!/usr/bin/env bash
#
# Build firmware for one or both boards (Layer 2 — build).
#
#   ./build/build.sh              # build both
#   ./build/build.sh corne        # Corne (QMK, wired)
#   ./build/build.sh lily58       # Lily58 (ZMK, wireless)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="${1:-all}"

case "$TARGET" in
    corne)  "$HERE/corne.sh" ;;
    lily58) "$HERE/lily58.sh" ;;
    all)    "$HERE/corne.sh"; "$HERE/lily58.sh" ;;
    *)
        echo "usage: $0 [corne|lily58|all]" >&2
        exit 1
        ;;
esac
