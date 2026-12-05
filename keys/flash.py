"""Flash a config to the board, one target at a time.

    python3 -m keys flash lily58-v2            # left half, then right
    python3 -m keys flash lily58-v2 right      # just one
    python3 -m keys flash lily58-v2 --reset    # include the optional settings_reset image
    python3 -m keys flash lily58-v2 --stale    # flash even though the config changed since the build

Each target is a small conversation with the hardware: tell the user what to
do, watch for the bootloader, write the image, confirm the board came back.
The engine reports each of those as events, so the terminal and the web
wizard show the same steps.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

from . import detect, firmware
from .boards import CATERINA, DFU, UF2, Target
from .configs import Config
from .jobs import Job

# Seconds to wait for the user to put a board in bootloader mode.
TIMEOUTS = {UF2: 30.0, DFU: 120.0, CATERINA: 120.0}
POLL = 0.1

# What to try once a keyboard is fully flashed.
KEY_TEST = (
    "Type a few letters on the left half — they should appear.",
    "Type a few letters on the right half — they travel through the other half.",
    "Hold a layer key and tap a key — the other layer should answer.",
)

# What to try again when a board never showed up.
HINTS = {
    UF2: "Double-tap RESET faster, or hold RESET while plugging the half in.",
    DFU: "Press the physical reset button on the Elite-C twice, quickly.",
    CATERINA: "Double-tap RESET faster. The bootloader only stays for a few seconds.",
}


class FlashTimeout(Exception):
    def __init__(self, target: Target):
        super().__init__(f"{target.label} did not appear in bootloader mode")
        self.target = target


def default_targets(cfg: Config) -> list[str]:
    """What "flash the keyboard" means for a board — every target that is not a recovery image."""
    return [t.id for t in cfg.board.targets if not t.optional]


def plan(cfg: Config, targets: list[str] | None) -> list[Target]:
    """Resolve target ids to the board's targets, in the board's order."""
    wanted = targets or default_targets(cfg)
    by_id = {t.id: t for t in cfg.board.targets}
    unknown = [t for t in wanted if t not in by_id]
    if unknown:
        raise ValueError(f"{cfg.board.label} has no target {', '.join(unknown)} — choose from {', '.join(by_id)}")
    return [by_id[t] for t in wanted]


def run(job: Job, cfg: Config, targets: list[str] | None = None, allow_stale: bool = False) -> dict:
    """Flash `targets` one after another. This is what the API calls.

    Raises firmware.StaleFirmware before touching anything if the config
    changed since it was built (unless allow_stale), and FlashTimeout when a
    board does not show up — nothing is written in either case.
    """
    detect.require_supported()
    chosen = plan(cfg, targets)
    firmware.require_ready(cfg, [t.id for t in chosen], allow_stale)

    for target in chosen:
        job.emit("step", target=target.id, title=target.label)
        METHODS[target.method](job, target, firmware.artifact_path(cfg, target.id))
    job.emit("done", message=f"Flashed {', '.join(t.label.lower() for t in chosen)}", targets=[t.id for t in chosen])
    return {"flashed": [t.id for t in chosen]}


# ---- waiting ------------------------------------------------------------------

def _wait_for(job: Job, timeout: float, probe):
    """Poll `probe` every POLL seconds until it returns something truthy, or time out (→ None)."""
    deadline = time.monotonic() + timeout
    while True:
        found = probe()
        if found:
            return found
        if time.monotonic() >= deadline:
            return None
        remaining = deadline - time.monotonic()
        job.sleep(min(POLL, max(remaining, 0)))


def _await_board(job: Job, target: Target, probe):
    """Emit the instruction, then wait for the bootloader. Raises FlashTimeout if it never comes."""
    job.emit("wait", target=target.id, method=target.method, timeout=TIMEOUTS[target.method], instruction=target.instruction)
    found = _wait_for(job, TIMEOUTS[target.method], probe)
    if found is None:
        job.emit("timeout", target=target.id, hint=HINTS[target.method], waited=TIMEOUTS[target.method])
        raise FlashTimeout(target)
    job.emit("detected", target=target.id, detail=str(found))
    return found


# ---- methods ------------------------------------------------------------------

def flash_uf2(job: Job, target: Target, path: Path) -> None:
    """Mass-storage bootloader (nice!nano): the board mounts as a drive; copy the .uf2 onto it."""
    drive = _await_board(job, target, detect.bootloader_drive)
    job.sleep(0.5)  # the volume can be read-only for a moment after mounting
    ejected = _write_image(path, drive)
    if ejected:
        job.emit("ok", target=target.id, message="Firmware written — the board ejected and is flashing.")
    else:
        job.emit("ok", target=target.id, message=f"Wrote {path.name} to {drive}")

    if _wait_for(job, 20.0, lambda: detect.bootloader_drive() is None) is None:
        job.emit("warn", message="The bootloader drive is still mounted — it should eject on its own shortly.")
    devices = _wait_for(job, 30.0, detect.zmk_devices)
    if devices:
        job.emit("info", message="The board is back as a USB keyboard: " + detect.describe(devices))
    else:
        job.emit("warn", message="No ZMK keyboard seen on USB yet. Normal for a battery-powered half that is not plugged in.")


def _write_image(src: Path, drive: str) -> bool:
    """Write the image as a plain byte stream — no extended attributes, no chmod.

    The bootloader flashes while the file is written and then resets, which
    unmounts the drive mid-write. macOS reports that as an I/O error, so a
    failed write whose drive has vanished is a success. Returns True if the
    board ejected during the write.
    """
    data = src.read_bytes()
    dst = os.path.join(drive, src.name)
    try:
        with open(dst, "wb") as fh:
            fh.write(data)
            fh.flush()
            try:
                os.fsync(fh.fileno())
            except OSError:
                pass  # some UF2 volumes do not support fsync; the write still lands
    except OSError:
        if detect.bootloader_drive() is None:
            return True
        raise
    return detect.bootloader_drive() is None


def flash_dfu(job: Job, target: Target, path: Path) -> None:
    """Atmel DFU bootloader (Elite-C): dfu-programmer erases, flashes and resets."""
    _await_board(job, target, lambda: detect.dfu_present(target.mcu))
    job.run(["dfu-programmer", target.mcu, "erase", "--force"])
    job.run(["dfu-programmer", target.mcu, "flash", str(path)])
    job.run(["dfu-programmer", target.mcu, "reset"])
    job.emit("ok", target=target.id, message=f"{target.label} flashed")


def flash_caterina(job: Job, target: Target, path: Path) -> None:
    """Caterina bootloader (Pro Micro): it appears as a new serial port for ~8 seconds; avrdude does the rest."""
    baseline = set(detect.serial_ports())
    port = _await_board(job, target, lambda: _new_port(baseline))
    job.run(["avrdude", "-p", target.mcu, "-c", "avr109", "-P", port, "-U", f"flash:w:{path}:i"])
    job.emit("ok", target=target.id, message=f"{target.label} flashed")


def _new_port(baseline: set[str]) -> str | None:
    return next(iter(sorted(set(detect.serial_ports()) - baseline)), None)


METHODS = {UF2: flash_uf2, DFU: flash_dfu, CATERINA: flash_caterina}

TOOLS = {DFU: "dfu-programmer", CATERINA: "avrdude"}


def missing_tools(cfg: Config, targets: list[str] | None = None) -> list[str]:
    """Command-line tools a flash of these targets needs that are not installed."""
    return sorted({TOOLS[t.method] for t in plan(cfg, targets) if t.method in TOOLS and not detect.tool(TOOLS[t.method])})


# ---- command line ------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    from .console import Console, cli

    parser = argparse.ArgumentParser(prog="python3 -m keys flash", description="Flash a config to the board, one target at a time.")
    parser.add_argument("config", help="a config slug such as lily58-v2 (see `python3 -m keys configs`)")
    parser.add_argument("targets", nargs="*", help="targets in order, e.g. left right (default: every non-recovery target)")
    parser.add_argument("--reset", action="store_true", help="also flash the optional settings-reset image")
    parser.add_argument("--stale", action="store_true", help="flash even though the config changed since the build")
    parser.add_argument("-y", "--yes", action="store_true", help="no prompts: do not offer retries")
    args = parser.parse_args(argv)
    console = Console()

    def engine(job: Job, cfg: Config) -> dict:
        targets = list(args.targets) or default_targets(cfg)
        if args.reset:
            targets += [t.id for t in cfg.board.targets if t.optional]
        missing = missing_tools(cfg, targets)
        if missing:
            raise RuntimeError(f"missing {', '.join(missing)} — install it with Homebrew")
        remaining = targets
        while True:
            try:
                result = run(job, cfg, remaining, allow_stale=args.stale)
                if set(result["flashed"]) >= set(default_targets(cfg)):
                    console.line()
                    for item in KEY_TEST:
                        console.line(f"  • {item}")
                return result
            except FlashTimeout as err:
                if args.yes or not console.ask(f"Retry {err.target.label.lower()}? [Y/n] "):
                    return {"flashed": []}
                remaining = remaining[remaining.index(err.target.id):]

    return cli("flash", args.config, engine)


if __name__ == "__main__":
    sys.exit(main())
