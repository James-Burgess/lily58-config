"""Named keymap configs, discovered from the config/ tree.

One folder under `config/<board>/` is one config (a "variant"):

    config/lily58/
        west.yml            optional: ZMK version for the board
        _template/          optional: files shared by every variant
        v1/                 a variant — must contain the board's keymap file
            lily58.keymap
            lily58.conf     optional, falls back to _template/, then the board folder
            lily58.json     optional, same fallback

Only directories are variants. Hidden (".foo") and underscore ("_template")
folders are skipped, so adding a variant is just `mkdir` — discovery runs on
every call, with no registry and no restart.
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

from . import repo
from .boards import BOARDS, Board

KEYMAP = "keymap"


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Config:
    slug: str
    board: Board
    name: str
    directory: Path                                    # absolute variant folder
    files: dict[str, str] = field(default_factory=dict)  # role -> repo-relative path

    @property
    def title(self) -> str:
        return f"{self.name} — {self.board.label}"

    def path(self, role: str) -> Path:
        """Absolute path of one of the config's files (role: keymap / conf / layout)."""
        if role not in self.files:
            raise ConfigError(f'config "{self.title}" has no "{role}" file')
        return repo.ROOT / self.files[role]

    def to_json(self) -> dict:
        return {
            "slug": self.slug,
            "board": self.board.id,
            "boardLabel": self.board.label,
            "name": self.name,
            "title": self.title,
            "dir": repo.rel(self.directory),
            "files": dict(self.files),
        }


def _natural_key(name: str):
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", name)]


def _find_keymap(variant_dir: Path, board: Board) -> Path | None:
    preferred = variant_dir / board.keymap
    if preferred.is_file():
        return preferred
    if not board.keymap_ext:
        return None
    matches = sorted(
        (
            p
            for p in variant_dir.iterdir()
            if p.is_file() and p.name.endswith(board.keymap_ext) and not p.name.startswith(".")
        ),
        key=lambda p: _natural_key(p.name),
    )
    return matches[0] if matches else None


def _find_extra(board_dir: Path, variant_dir: Path, name: str) -> Path | None:
    """A variant file wins; otherwise the board template, then the board folder."""
    for candidate in (variant_dir / name, board_dir / "_template" / name, board_dir / name):
        if candidate.is_file():
            return candidate
    return None


def discover(config_root: Path | None = None) -> list[Config]:
    """Every config under config/, ordered by board then variant name (v2 after v10 sorts wrong → natural)."""
    config_root = Path(config_root) if config_root else repo.CONFIG_ROOT
    configs: list[Config] = []
    for board in BOARDS.values():
        board_dir = config_root / board.id
        if not board_dir.is_dir():
            continue
        variants = sorted(
            (p for p in board_dir.iterdir() if p.is_dir() and not p.name.startswith((".", "_"))),
            key=lambda p: _natural_key(p.name),
        )
        for variant_dir in variants:
            keymap = _find_keymap(variant_dir, board)
            if not keymap:
                continue
            files = {KEYMAP: keymap}
            for role, name in board.extras:
                found = _find_extra(board_dir, variant_dir, name)
                if found:
                    files[role] = found
            configs.append(
                Config(
                    slug=f"{board.id}-{variant_dir.name}",
                    board=board,
                    name=variant_dir.name,
                    directory=variant_dir,
                    files={role: repo.rel(path) for role, path in files.items()},
                )
            )
    return configs


def get(slug: str) -> Config | None:
    return next((c for c in discover() if c.slug == slug), None)


def require(slug: str) -> Config:
    cfg = get(slug)
    if not cfg:
        raise ConfigError(f"unknown config: {slug}")
    return cfg


def defaults() -> dict[str, str | None]:
    """First discovered variant per board — the one a board page opens on."""
    found: dict[str, str | None] = {board_id: None for board_id in BOARDS}
    for cfg in discover():
        if found[cfg.board.id] is None:
            found[cfg.board.id] = cfg.slug
    return found


def to_json() -> dict:
    return {"configs": [c.to_json() for c in discover()], "defaults": defaults()}


# ---- file access ------------------------------------------------------------
#
# A save is refused unless the text looks like the right kind of file, so a bad
# payload can never clobber a keymap with settings, or the reverse.

GUARDS = {
    KEYMAP: lambda board, text: board.keymap_guard(text),
    "conf": lambda board, text: re.search(r"CONFIG_[A-Z0-9_]+", text, re.IGNORECASE) is not None,
    "layout": lambda board, text: text.strip().startswith("{") and "layouts" in text,
}


def read(cfg: Config, role: str) -> str:
    return cfg.path(role).read_text(encoding="utf-8")


def write(cfg: Config, role: str, text: str) -> int:
    path = cfg.path(role)
    if not path.resolve().is_relative_to(repo.CONFIG_ROOT):
        raise ConfigError(f"refusing to write outside config/: {path}")
    if not GUARDS[role](cfg.board, text):
        raise ConfigError(f"refusing to write {cfg.files[role]}: content looks wrong")
    path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


# ---- command line -----------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args and args[0] in ("-h", "--help"):
        print("usage: python3 -m keys configs            # list every discovered config")
        return 0
    configs = discover()
    for cfg in configs:
        print(f"{cfg.title:<22} {cfg.slug:<14} {cfg.files[KEYMAP]}")
    if not configs:
        print("no configs found — add config/<board>/<variant>/ with a keymap file")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
