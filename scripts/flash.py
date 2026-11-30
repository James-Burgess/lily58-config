#!/usr/bin/env python3
"""
Lily58 (nice!nano / ZMK) guided flasher with verification.

Walks you through flashing the left and right halves one at a time, verifies
each flash, then runs a short key test.

Why this script (instead of plain `cp`):
  * macOS `cp` copies extended attributes and sets permissions, which the
    nice!nano UF2 bootloader rejects -> "Input/output error".
  * The NICENANO drive only stays mounted ~5 s after a reset double-tap.
  This script waits for the drive, writes the UF2 as a plain byte stream,
  and watches the board reboot.

Usage:
  python3 scripts/flash.py               # guided walkthrough
  python3 scripts/flash.py --status      # just detect drives / boards
  python3 scripts/flash.py --side left   # flash only the left half
  python3 scripts/flash.py --firmware-dir path/to/firmware

The firmware .uf2 files are looked up in --firmware-dir (default .build/firmware).
"""

import argparse
import glob
import json
import os
import subprocess
import sys
import time

# ---------------------------------------------------------------------------
# Detection helpers
# ---------------------------------------------------------------------------

# Volume names the nice!nano (or similar) bootloader exposes.
BOOTLOADER_NAMES = ("NICENANO", "NRF52BOOT", "ADAFRUIT", "RPI-RP2")

GREEN = "\033[32m"
RED = "\033[31m"
YELLOW = "\033[33m"
CYAN = "\033[36m"
BOLD = "\033[1m"
RESET = "\033[0m"


def color(text, code, enabled=True):
    return f"{code}{text}{RESET}" if enabled else text


def ok(msg):
    return color("✓ " + msg, GREEN)


def bad(msg):
    return color("✗ " + msg, RED)


def warn(msg):
    return color("! " + msg, YELLOW)


def info(msg):
    return color("» " + msg, CYAN)


def list_volumes():
    path = "/Volumes"
    if not os.path.isdir(path):
        return []
    try:
        return sorted(os.listdir(path))
    except OSError:
        return []


def find_bootloader_drive():
    for vol in list_volumes():
        upper = vol.upper()
        if any(name in upper for name in BOOTLOADER_NAMES):
            return os.path.join("/Volumes", vol)
    return None


def wait_for_drive(timeout=25.0, interval=0.1):
    deadline = time.time() + timeout
    while time.time() < deadline:
        drive = find_bootloader_drive()
        if drive:
            return drive
        time.sleep(interval)
    return None


def wait_until(predicate, timeout, interval=0.2):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return False


def usb_devices():
    """Return list of USB devices that look like a ZMK keyboard (VID 0x1d50)."""
    try:
        out = subprocess.run(
            ["system_profiler", "SPUSBDataType", "-json"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        data = json.loads(out)
    except (OSError, subprocess.CalledProcessError, json.JSONDecodeError):
        return []

    found = []

    def walk(items):
        for it in items:
            mfr = (it.get("manufacturer") or "").lower()
            vid = (it.get("vendor_id") or "").lower()
            if "zmk" in mfr or vid == "0x1d50":
                found.append(it)
            walk(it.get("_items") or [])

    walk(data.get("SPUSBDataType") or [])
    return found


def zmk_present():
    return len(usb_devices()) > 0


def describe_zmk():
    devs = usb_devices()
    if not devs:
        return "no ZMK device detected"
    parts = []
    for d in devs:
        serial = d.get("serial_num") or "?"
        parts.append(f"{d.get('manufacturer', 'ZMK')} (serial {serial})")
    return "; ".join(parts)


# ---------------------------------------------------------------------------
# Firmware discovery
# ---------------------------------------------------------------------------

def discover_uf2(firmware_dir):
    """Map {'left': path, 'right': path, 'settings_reset': path} from .uf2 files."""
    firmware_dir = os.path.abspath(os.path.expanduser(firmware_dir))
    files = sorted(glob.glob(os.path.join(firmware_dir, "*.uf2")))
    result = {}
    for f in files:
        base = os.path.basename(f).lower()
        if "settings_reset" in base or "settings-reset" in base:
            result["settings_reset"] = f
        elif "left" in base:
            result["left"] = f
        elif "right" in base:
            result["right"] = f
    return result, firmware_dir


# ---------------------------------------------------------------------------
# Flash routine
# ---------------------------------------------------------------------------

def write_uf2(src, drive):
    """Write a .uf2 as a plain byte stream (no xattrs / chmod).

    The nice!nano bootloader flashes the .uf2 *while you write it* and then
    resets, ejecting the drive. macOS reports that as an I/O error, so a
    write that raises OSError after the drive vanished is actually a success.
    Returns (dst, ejected) where ejected means the drive disappeared mid-write.
    """
    data = open(src, "rb").read()
    dst = os.path.join(drive, os.path.basename(src))
    try:
        with open(dst, "wb") as fh:
            fh.write(data)
            fh.flush()
            try:
                os.fsync(fh.fileno())
            except OSError:
                pass  # some UF2 volumes don't support fsync; the write still lands
    except OSError as e:
        if find_bootloader_drive() is None:
            return dst, True  # bootloader flashed + reset -> normal
        raise e
    return dst, find_bootloader_drive() is None


def flash_one(uf2_path, label, timeout=25.0):
    print()
    print(BOLD + f"── Flash {label} ──" + RESET)
    print(f"  Firmware: {os.path.basename(uf2_path)}")
    print(f"  {info('Double-tap the RESET button on the ' + label + ' now.')}")
    try:
        input(f"  {info('Press Enter once the reset is double-tapped...')}")
    except EOFError:
        pass

    print(f"  waiting for the bootloader drive…", end="", flush=True)
    drive = wait_for_drive(timeout=timeout)
    if not drive:
        print(bad(f"no NICENANO drive appeared within {timeout:.0f}s."))
        print("    Try double-tapping faster, or hold RESET while plugging in.")
        return False
    print(f"  mounted at {drive}")

    # The drive can be briefly read-only right after mounting; settle a moment.
    time.sleep(0.6)

    try:
        dst, ejected = write_uf2(uf2_path, drive)
    except OSError as e:
        print(bad(f"write failed: {e}"))
        print("    Re-enter bootloader and retry (drag the file in Finder as a fallback).")
        return False

    if ejected:
        print(ok(f"firmware written — the board ejected to flash (normal)"))
    else:
        print(ok(f"wrote {os.path.basename(dst)}"))

    print("  waiting for the board to flash and reboot…", end="", flush=True)
    drive_gone = wait_until(lambda: find_bootloader_drive() is None, timeout=20.0)
    if drive_gone:
        print(" drive ejected")
    else:
        print(" (drive still mounted — it may eject shortly)")

    print("  waiting for the board to re-enumerate as a ZMK keyboard…", end="", flush=True)
    re_enum = wait_until(zmk_present, timeout=30.0)
    if re_enum:
        print(ok("board is back: " + describe_zmk()))
    else:
        print(YELLOW + "  ! board flashed, but no USB ZMK device seen yet." + RESET)
        print("    This is normal for a battery-powered peripheral half. If this is the")
        print("    central half, check the cable / confirm it powers on.")
    return True


# ---------------------------------------------------------------------------
# Verification / key tests
# ---------------------------------------------------------------------------

def verify_step(label):
    print()
    print(BOLD + f"── Verify {label} ──" + RESET)
    print(f"  {info('Open a text field (any app) and do the following, then confirm:')}")
    return input("  Type the result (y=yes, n=no, s=skip): ").strip().lower()


# ---------------------------------------------------------------------------
# Status
# ---------------------------------------------------------------------------

def show_status(firmware_dir):
    print(BOLD + "── Status ──" + RESET)
    drive = find_bootloader_drive()
    print("  bootloader drive:", drive if drive else "not mounted")
    print("  ZMK devices:", describe_zmk())
    uf2, _ = discover_uf2(firmware_dir)
    if uf2:
        print("  firmware found:")
        for key in ("left", "right", "settings_reset"):
            if key in uf2:
                print(f"    - {key}: {os.path.basename(uf2[key])}")
    else:
        print(warn(f"no .uf2 files found under {firmware_dir}"))


# ---------------------------------------------------------------------------
# Wizard
# ---------------------------------------------------------------------------

def wizard(args):
    uf2, firmware_dir = discover_uf2(args.firmware_dir)
    if not uf2:
        print(bad(f"no .uf2 firmware found in {firmware_dir}."))
        print("    Run the GitHub Action (or `west build`) and point --firmware-dir at it.")
        return 1

    print(BOLD + "Lily58 flasher — flash one half at a time" + RESET)
    show_status(args.firmware_dir)

    # Decide which halves to flash
    sides = []
    if args.side:
        sides = [args.side]
    else:
        sides = ["left", "right"]

    for side in sides:
        if side not in uf2:
            print(bad(f"no {side} firmware found — skipping."))
            continue
        if not flash_one(uf2[side], side + " half", args.timeout):
            print(warn(f"flash of {side} did not complete cleanly — see messages above."))
            retry = input("  Retry? (y/n): ").strip().lower()
            if retry.startswith("y"):
                flash_one(uf2[side], side + " half", args.timeout)

    # Optional settings reset
    if not args.side and "settings_reset" in uf2 and not args.no_settings:
        do_reset = input(
            "\n" + info("Flash settings_reset too? (only if the halves won't pair; y/n): ")
        ).strip().lower()
        if do_reset.startswith("y"):
            flash_one(uf2["settings_reset"], "settings_reset", args.timeout)
            print(warn("settings reset done — re-pair Bluetooth and re-flash the normal firmware afterwards."))

    # Verification
    print()
    print(BOLD + "── Key test ──" + RESET)
    print("  Once both halves are flashed and powered on:")
    print("    1. Left half plugged into USB, type a few letters -> they should appear.")
    print("    2. Hold LOWER (right thumb) and tap Q -> should send F1.")
    print("    3. Hold RAISE (left thumb) and tap Q -> should send '1'.")
    print("    4. Type on the RIGHT half -> keys should reach the host through the left half.")
    input("  Press Enter when done testing.")

    print()
    print(ok("all done."))
    show_status(args.firmware_dir)
    return 0


def main():
    ap = argparse.ArgumentParser(description="Guided Lily58 ZMK flasher")
    ap.add_argument("--firmware-dir", default=".build/firmware",
                    help="directory containing the .uf2 files (default: .build/firmware)")
    ap.add_argument("--side", choices=["left", "right"],
                    help="flash only this half")
    ap.add_argument("--settings-reset", dest="do_reset", action="store_true",
                    help="also flash settings_reset")
    ap.add_argument("--no-settings", action="store_true",
                    help="never offer settings_reset")
    ap.add_argument("--timeout", type=float, default=25.0,
                    help="seconds to wait for the bootloader drive (default 25)")
    ap.add_argument("--status", action="store_true", help="just print detection status")
    args = ap.parse_args()

    if args.status:
        show_status(args.firmware_dir)
        return 0

    try:
        return wizard(args)
    except KeyboardInterrupt:
        print("\naborted.")
        return 130


if __name__ == "__main__":
    sys.exit(main())
