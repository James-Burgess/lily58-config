#!/usr/bin/env bash
#
# Build Lily58 firmware locally with Docker — no GitHub required.
#
#   ./build/lily58.sh            # all shields
#   ./build/lily58.sh left       # lily58_left
#   ./build/lily58.sh right      # lily58_right
#   ./build/lily58.sh settings_reset
#
# The first run builds the image (pulls the ZMK toolchain and vendors ZMK +
# Zephyr); later runs are offline. Output: .build/firmware/*.uf2
set -euo pipefail

cd "$(dirname "$0")/.."

docker compose build
docker compose run --rm firmware "$@"
