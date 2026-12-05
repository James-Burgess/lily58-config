#!/usr/bin/env bash
#
# Flash the Corne firmware (Layer 3 — flash).
#
#   ./flash/corne.sh left    # Elite-C  (Atmel DFU bootloader)
#   ./flash/corne.sh right   # Pro Micro (Caterina bootloader)
#
# Each side is a different bootloader, so the procedure differs:
#   left  -> double-tap RESET, then dfu-programmer writes over DFU
#   right -> double-tap RESET, then avrdude writes over the Caterina serial port
#
# Watches for the bootloader for ~2 minutes so you can time the reset tap.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HEX="${HEX:-$ROOT/.build/corne/crkbd_rev1_jim.hex}"
SIDE="${1:-}"

usage() {
    echo "usage: $0 left|right" >&2
    echo "  left   Elite-C  (DFU bootloader)" >&2
    echo "  right  Pro Micro (Caterina bootloader)" >&2
    exit 1
}

[ -f "$HEX" ] || {
    echo "!! no firmware at $HEX" >&2
    echo "   run ./build/corne.sh first" >&2
    exit 1
}

flash_left() {
    echo "Elite-C (DFU): double-tap RESET on the LEFT half now..."
    for _ in $(seq 1 240); do
        if dfu-programmer atmega32u4 get bootloader-version >/dev/null 2>&1; then
            dfu-programmer atmega32u4 erase --force
            dfu-programmer atmega32u4 flash "$HEX"
            dfu-programmer atmega32u4 reset
            echo "==> left (Elite-C) flashed"
            return 0
        fi
        sleep 0.5
    done
    echo "!! timed out waiting for the DFU bootloader" >&2
    return 1
}

flash_right() {
    echo "Pro Micro (Caterina): double-tap RESET on the RIGHT half now..."
    local baseline new
    baseline=$(ls /dev/cu.usbmodem* 2>/dev/null | sort)
    for _ in $(seq 1 240); do
        new=$(comm -13 \
            <(printf '%s\n' "$baseline") \
            <(printf '%s\n' "$(ls /dev/cu.usbmodem* 2>/dev/null | sort)") \
            | head -1)
        if [ -n "$new" ]; then
            avrdude -p atmega32u4 -c avr109 -P "$new" -U "flash:w:$HEX:i"
            echo "==> right (Pro Micro) flashed"
            return 0
        fi
        sleep 0.5
    done
    echo "!! timed out waiting for the Caterina bootloader" >&2
    return 1
}

case "$SIDE" in
    left)  flash_left ;;
    right) flash_right ;;
    *)     usage ;;
esac
