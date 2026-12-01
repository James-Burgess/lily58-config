#!/usr/bin/env bash
#
# Build Lily58 firmware locally with Docker — no GitHub required.
#
#   ./scripts/build-firmware.sh            # all shields
#   ./scripts/build-firmware.sh left       # lily58_left
#   ./scripts/build-firmware.sh right      # lily58_right
#   ./scripts/build-firmware.sh settings_reset
#
# The first run builds the image (pulls the ZMK toolchain and vendors ZMK +
# Zephyr); later runs are offline. Output: .build/firmware/*.uf2
set -euo pipefail

cd "$(dirname "$0")/.."

docker compose build
docker compose run --rm firmware "$@"
