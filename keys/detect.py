"""What is plugged in right now — macOS only.

Pure queries with no waiting: flash.py owns the "wait for the board" loops and
calls these every fraction of a second.
"""

from __future__ import annotations

import glob
import os
import plistlib
import subprocess
import sys
from pathlib import Path

VOLUMES = Path("/Volumes")

# Volume names a mass-storage (UF2) bootloader may expose.
BOOTLOADER_NAMES = ("NICENANO", "NRF52BOOT", "ADAFRUIT", "RPI-RP2")

# ZMK firmware enumerates as a USB keyboard with this vendor id.
ZMK_VENDOR_ID = 0x1D50


def supported() -> bool:
    return sys.platform == "darwin"


def require_supported() -> None:
    if not supported():
        raise RuntimeError("hardware detection is macOS-only (ioreg, /Volumes, dfu-programmer)")


def bootloader_drive(volumes: Path = VOLUMES) -> str | None:
    """Mount point of a UF2 bootloader currently in range, if any."""
    try:
        names = os.listdir(volumes)
    except OSError:
        return None
    for name in sorted(names):
        if any(tag in name.upper() for tag in BOOTLOADER_NAMES):
            return str(volumes / name)
    return None


def usb_devices() -> list[dict]:
    """Every USB device, via one ioreg call (~30 ms). Fast enough to poll."""
    try:
        out = subprocess.run(
            ["ioreg", "-a", "-l", "-p", "IOUSB"],
            capture_output=True,
            check=True,
            timeout=10,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return []

    found: list[dict] = []

    def walk(node: dict) -> None:
        if "idVendor" in node:
            found.append(
                {
                    "vendor_id": node["idVendor"],
                    "product_id": node.get("idProduct"),
                    "vendor": node.get("USB Vendor Name", ""),
                    "product": node.get("USB Product Name", ""),
                    "serial": node.get("USB Serial Number", ""),
                }
            )
        for child in node.get("IORegistryEntryChildren", []):
            walk(child)

    walk(plistlib.loads(out))
    return found


def zmk_devices() -> list[dict]:
    """Keyboards running ZMK — what a nice!nano re-enumerates as after a flash."""
    return [d for d in usb_devices() if d["vendor_id"] == ZMK_VENDOR_ID or "zmk" in d["vendor"].lower()]


def describe(devices: list[dict]) -> str:
    if not devices:
        return "none detected"
    return "; ".join(f"{d['vendor'] or 'ZMK'} {d['product']} (serial {d['serial'] or '?'})".strip() for d in devices)


def serial_ports() -> list[str]:
    """USB serial ports — a Caterina bootloader shows up as a new one."""
    return sorted(glob.glob("/dev/cu.usbmodem*"))


def dfu_present(mcu: str) -> bool:
    """True while an Atmel DFU bootloader is waiting."""
    try:
        proc = subprocess.run(
            ["dfu-programmer", mcu, "get", "bootloader-version"],
            capture_output=True,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return proc.returncode == 0


def tool(name: str) -> bool:
    """Whether a command-line tool is installed."""
    from shutil import which

    return which(name) is not None
