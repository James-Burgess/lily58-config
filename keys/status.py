"""What is connected and what is built — the starting point for any flash."""

from __future__ import annotations

import sys

from . import configs, detect, firmware
from .configs import Config


def tools(cfg: Config) -> dict[str, bool]:
    """Command-line tools this board needs, and whether each is installed."""
    needed = ["docker"] if cfg.board.zmk else ["qmk"]
    needed += sorted({t.method for t in cfg.board.targets if t.mcu})
    needed = sorted(set(needed))
    return {name: detect.tool(name) for name in needed}


def snapshot(cfg: Config) -> dict:
    """Hardware in range plus the firmware state of `cfg`. Safe to call repeatedly."""
    state: dict = {"config": cfg.slug, "supported": detect.supported()}
    if detect.supported():
        mcus = {t.mcu for t in cfg.board.targets if t.mcu}
        state.update(
            bootloader_drive=detect.bootloader_drive(),
            zmk_devices=detect.zmk_devices(),
            serial_ports=detect.serial_ports(),
            dfu=any(detect.dfu_present(mcu) for mcu in mcus),
        )
    state["tools"] = _tools(cfg)
    state["firmware"] = firmware.status(cfg)
    return state


def _tools(cfg: Config) -> dict[str, bool]:
    from .flash import TOOLS

    needed = ["docker"] if cfg.board.zmk else ["qmk"]
    needed += [TOOLS[t.method] for t in cfg.board.targets if t.method in TOOLS]
    return {name: detect.tool(name) for name in sorted(set(needed))}


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args and args[0] in ("-h", "--help"):
        print("usage: python3 -m keys status [config]      # what is connected, what is built")
        return 0
    found = [configs.require(args[0])] if args else configs.discover()
    for cfg in found:
        _print(cfg)
    if not found:
        print("no configs found under config/")
    return 0


def _print(cfg: Config) -> None:
    state = snapshot(cfg)
    print(f"── {cfg.title} ──")
    methods = {t.method for t in cfg.board.targets}
    if state["supported"]:
        if "uf2" in methods:
            print(f"  bootloader drive : {state['bootloader_drive'] or 'none'}")
            print(f"  ZMK keyboards    : {detect.describe(state['zmk_devices'])}")
        if "dfu" in methods:
            print(f"  DFU bootloader   : {'yes' if state['dfu'] else 'no'}")
        if "caterina" in methods:
            print(f"  serial ports     : {', '.join(state['serial_ports']) or 'none'}")
    else:
        print("  hardware detection is macOS-only")
    print("  tools            : " + "  ".join(f"{name} {'✓' if ok else '✗'}" for name, ok in state["tools"].items()))
    fw = state["firmware"]
    if not fw["built"]:
        print("  firmware         : not built")
    else:
        mark = "STALE — the config changed since the build" if fw["stale"] else "up to date"
        print(f"  firmware         : built {fw['built_at']} · {mark}")
    for art in fw["artifacts"]:
        size = f"{art['size'] / 1024:.0f} KB" if art["size"] else "missing"
        print(f"    {art['name']:<36} {size}")

if __name__ == "__main__":
    raise SystemExit(main())
