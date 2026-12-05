"""Built firmware: where it lands, what it was built from, and whether it is stale.

Every build writes `.build/firmware/<board>/<variant>/` — the images plus a
`manifest.json` recording a digest of the config files it was built from.
Comparing that digest with the files on disk tells the editor whether the
keyboard is running what you see on screen.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from . import repo
from .configs import Config

MANIFEST = "manifest.json"


class StaleFirmware(Exception):
    """The config on disk differs from what the firmware was built from."""


def out_dir(board_id: str, variant: str, root: Path | None = None) -> Path:
    return (root or repo.FIRMWARE_ROOT) / board_id / variant


def artifact_name(cfg: Config, target_id: str) -> str:
    """File name of the image that flashes `target_id`. A QMK hex serves every target."""
    if cfg.board.zmk:
        return f"{dict(cfg.board.zmk.shields)[target_id]}.uf2"
    return f"{cfg.board.qmk.keyboard.replace('/', '_')}_{cfg.name}.hex"


def artifact_path(cfg: Config, target_id: str, root: Path | None = None) -> Path:
    return out_dir(cfg.board.id, cfg.name, root) / artifact_name(cfg, target_id)


def manifest_path(cfg: Config, root: Path | None = None) -> Path:
    return out_dir(cfg.board.id, cfg.name, root) / MANIFEST


def config_digest(cfg: Config) -> str:
    """Fingerprint of every file that makes up the config. Changes when any of them is saved."""
    digest = hashlib.sha256()
    for role in sorted(cfg.files):
        digest.update(role.encode())
        digest.update(b"\0")
        digest.update(cfg.path(role).read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()


def _git_head() -> str | None:
    try:
        return subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=repo.ROOT, capture_output=True, text=True, timeout=5, check=True
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return None


def read_manifest(cfg: Config, root: Path | None = None) -> dict | None:
    try:
        return json.loads(manifest_path(cfg, root).read_text())
    except (OSError, ValueError):
        return None


def write_manifest(cfg: Config, root: Path | None = None) -> dict:
    manifest = {
        "board": cfg.board.id,
        "variant": cfg.name,
        "config": cfg.slug,
        "built_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "digest": config_digest(cfg),
        "git_head": _git_head(),
    }
    path = manifest_path(cfg, root)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


def status(cfg: Config, root: Path | None = None) -> dict:
    """Everything the editor shows about a config's firmware, in one call.

    built  a build of this config has completed (a manifest exists)
    stale  the config changed since then
    ready  every non-optional target has an image on disk, built from the current config
    """
    manifest = read_manifest(cfg, root)
    digest = config_digest(cfg)
    artifacts: dict[str, dict] = {}
    for target in cfg.board.targets:
        path = artifact_path(cfg, target.id, root)
        entry = artifacts.setdefault(path.name, {"name": path.name, "size": None, "targets": []})
        entry["targets"].append(target.id)
        if path.is_file():
            entry["size"] = path.stat().st_size
    required = [a for a in artifacts.values() if any(not _is_optional(cfg, t) for t in a["targets"])]
    return {
        "config": cfg.slug,
        "board": cfg.board.id,
        "variant": cfg.name,
        "firmware": cfg.board.firmware,
        "digest": digest,
        "built": manifest is not None,
        "built_at": manifest.get("built_at") if manifest else None,
        "stale": manifest is not None and manifest.get("digest") != digest,
        "ready": all(a["size"] for a in required),
        "artifacts": list(artifacts.values()),
        "targets": [
            {
                "id": t.id,
                "label": t.label,
                "method": t.method,
                "instruction": t.instruction,
                "optional": t.optional,
            }
            for t in cfg.board.targets
        ],
    }


def _is_optional(cfg: Config, target_id: str) -> bool:
    return any(t.id == target_id and t.optional for t in cfg.board.targets)


def require_ready(cfg: Config, target_ids: list[str], allow_stale: bool = False, root: Path | None = None) -> dict:
    """Raise a clear error unless every requested target has an image built from the current config."""
    if read_manifest(cfg, root) is None:
        raise LookupError(f"no firmware built for {cfg.title} — build it first")
    missing = [t for t in target_ids if not artifact_path(cfg, t, root).is_file()]
    if missing:
        raise LookupError(f"missing firmware image for {', '.join(missing)} — build it first")
    state = status(cfg, root)
    if state["stale"] and not allow_stale:
        raise StaleFirmware(f"{cfg.title} changed since its firmware was built — rebuild first")
    return state
