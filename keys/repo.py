"""Every filesystem path the backend uses, in one place.

    config/             keymaps + board config — the source of truth
    .build/firmware/    built firmware, one folder per board and variant (+ manifest.json)
    .build/zmk/         persistent west build trees for the ZMK container
    .cache/qmk/         upstream QMK checkout
    editor/             static web clients served by `python3 -m keys`
    docker/             the ZMK toolchain image recipe
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

CONFIG_ROOT = ROOT / "config"
BUILD_ROOT = ROOT / ".build"
FIRMWARE_ROOT = BUILD_ROOT / "firmware"
ZMK_BUILD_ROOT = BUILD_ROOT / "zmk"
CACHE_ROOT = ROOT / ".cache"
QMK_CACHE = CACHE_ROOT / "qmk"
EDITOR_ROOT = ROOT / "editor"
DOCKER_ROOT = ROOT / "docker"


def rel(path) -> str:
    """A path inside the repo as a clean forward-slash string (for display + JSON)."""
    return Path(path).resolve().relative_to(ROOT).as_posix()
