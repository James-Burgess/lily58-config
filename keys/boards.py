"""The board registry — the single place that describes a keyboard.

Everything else in `keys/` is board-agnostic and reads its rules from here:
config discovery, the build recipe, the flash targets and the web editor all
ask `BOARDS[board_id]` what to do. Adding a keyboard is a data change in this
file, not new code.

Layout convention under `config/`:

    config/<board>/
        west.yml          optional: ZMK version for the board (ZMK boards only)
        _template/        optional: files shared by every variant of the board
        <variant>/        one keymap variant — required keymap file + optional extras

Adding a board
--------------
* **Another ZMK keyboard with an existing shield** (e.g. a future PCB that
  reuses a stock ZMK shield): add a `Board(firmware="zmk", zmk=Zmk(...))` with
  its shields and a `west.yml` under `config/<board>/`.
* **A PCB with its own shield**: keep the shield's ZMK sources in
  `config/<board>/zmk/` and mount it into the container as
  `-DZMK_EXTRA_MODULES` — the `Zmk` dataclass is the place to extend for that.
* **A QMK keyboard**: add `Board(firmware="qmk", qmk=Qmk(...))`; variants are
  overlaid into `keyboards/<keyboard>/keymaps/<variant>/` at build time.
"""

from dataclasses import dataclass

# Firmware toolchains a board can use. The value selects the build + flash
# strategies in build.py / flash.py.
ZMK = "zmk"
QMK = "qmk"

# Flash methods (see flash.py).
UF2 = "uf2"              # mass-storage bootloader: copy a .uf2 onto the drive
DFU = "dfu"              # Atmel DFU bootloader via dfu-programmer
CATERINA = "caterina"    # Caterina (Pro Micro) bootloader via avrdude


@dataclass(frozen=True)
class Zmk:
    board: str                                 # west/Zephyr board id, e.g. "nice_nano//zmk"
    shields: tuple[tuple[str, str], ...]       # (target id, shield) pairs to build
    snippets: tuple[str, ...] = ()             # ZMK snippets to enable, e.g. ("studio-rpc-usb-uart",)


@dataclass(frozen=True)
class Qmk:
    keyboard: str                              # e.g. "crkbd/rev1"
    submodules: tuple[str, ...] = ()           # upstream submodules the build needs
    exclude: tuple[str, ...] = ()              # variant subfolders never copied into the keymap


@dataclass(frozen=True)
class Target:
    """One thing that can be flashed, and what the user must do to make it appear."""

    id: str
    label: str
    method: str            # UF2 | DFU | CATERINA
    instruction: str       # the physical action, shown while we wait for it
    mcu: str = ""          # DFU/Caterina: the avr part
    optional: bool = False # recovery images, offered only on request


@dataclass(frozen=True)
class Board:
    id: str                                   # folder name under config/, slug prefix
    label: str
    firmware: str                             # ZMK | QMK
    editor: str                               # URL mount of the board's keymap editor
    keymap: str                               # preferred keymap file name
    keymap_ext: str | None                    # fallback: any file with this extension
    extras: tuple[tuple[str, str], ...] = ()  # (role, file name) of optional editable files
    zmk: Zmk | None = None
    qmk: Qmk | None = None
    targets: tuple[Target, ...] = ()

    @property
    def keymap_guard(self):
        return KEYMAP_GUARDS[self.firmware]


BOARDS: dict[str, Board] = {
    "lily58": Board(
        id="lily58",
        label="Lily58",
        firmware=ZMK,
        editor="/lily/",
        keymap="lily58.keymap",
        keymap_ext=".keymap",
        extras=(("conf", "lily58.conf"), ("layout", "lily58.json")),
        zmk=Zmk(
            board="nice_nano//zmk",
            shields=(("left", "lily58_left"), ("right", "lily58_right"), ("settings_reset", "settings_reset")),
            snippets=("studio-rpc-usb-uart",),
        ),
        targets=(
            Target("left", "Left half", UF2, "Double-tap RESET on the left half."),
            Target("right", "Right half", UF2, "Double-tap RESET on the right half."),
            Target(
                "settings_reset",
                "Settings reset",
                UF2,
                "Double-tap RESET on the half that needs its settings cleared.",
                optional=True,
            ),
        ),
    ),
    "corne": Board(
        id="corne",
        label="Corne",
        firmware=QMK,
        editor="/corne/",
        keymap="keymap.c",
        keymap_ext=None,
        qmk=Qmk(keyboard="crkbd/rev1", submodules=("lib/lufa", "lib/printf"), exclude=("dev_files",)),
        targets=(
            Target("left", "Left half (Elite-C)", DFU, "Plug USB into the left half, then double-tap RESET.", mcu="atmega32u4"),
            Target(
                "right",
                "Right half (Pro Micro)",
                CATERINA,
                "Move the USB cable to the right half, then double-tap RESET.",
                mcu="atmega32u4",
            ),
        ),
    ),
}


def keymap_guard_zmk(text: str) -> bool:
    return "zmk,keymap" in text


def keymap_guard_qmk(text: str) -> bool:
    return "keymaps[" in text and "MATRIX_ROWS" in text


# Per-firmware "does this text look like the right kind of keymap" checks, so a
# bad save can never clobber a file with the wrong kind of content.
KEYMAP_GUARDS = {ZMK: keymap_guard_zmk, QMK: keymap_guard_qmk}


def get(board_id: str) -> Board:
    return BOARDS[board_id]
