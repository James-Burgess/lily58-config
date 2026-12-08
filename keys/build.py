"""Compile firmware for one config.

    python3 -m keys build lily58-v2          # every image
    python3 -m keys build lily58-v2 left     # just one

ZMK boards build inside the Docker image described by `docker/Dockerfile` —
one image per board, because each board pins its own ZMK version in
`config/<board>/west.yml`. QMK boards compile from a cached upstream checkout
with the variant overlaid into it. Either way the images land in
`.build/firmware/<board>/<variant>/` next to a manifest describing what they
were built from.
"""

from __future__ import annotations

import argparse
import hashlib
import shutil
import sys
from pathlib import Path

from . import detect, firmware, repo
from .boards import ZMK
from .configs import Config, require
from .jobs import Job

QMK_REPO = "https://github.com/qmk/qmk_firmware.git"


def plan(cfg: Config, targets: list[str] | None = None) -> list[str]:
    """Validate the requested targets. An empty list means every image for the board."""
    known = [t.id for t in cfg.board.targets]
    wanted = list(targets or known)
    unknown = [t for t in wanted if t not in known]
    if unknown:
        raise ValueError(f"{cfg.board.label} has no target {', '.join(unknown)} — choose from {', '.join(known)}")
    return wanted


def run(job: Job, cfg: Config, targets: list[str] | None = None) -> dict:
    """Build `cfg` and record a manifest. This is what the API calls."""
    targets = plan(cfg, targets)
    if cfg.board.zmk:
        _build_zmk(job, cfg, targets)
    else:
        _build_qmk(job, cfg)

    missing = [t for t in targets if not firmware.artifact_path(cfg, t).is_file()]
    if missing:
        raise RuntimeError(f"the build finished without producing an image for {', '.join(missing)}")
    manifest = firmware.write_manifest(cfg)
    artifacts = [firmware.artifact_path(cfg, t).name for t in targets]
    job.emit("done", message=f"Built {cfg.title}", artifacts=artifacts, built_at=manifest["built_at"])
    return {"artifacts": artifacts}


# ---- ZMK (inside Docker) ----------------------------------------------------

def zmk_build_cache(cfg: Config) -> Path:
    """Where the west build trees for `cfg` live.

    One tree per variant: ZMK's CMake cache pins the first ZMK_CONFIG it sees,
    so sharing a tree between variants silently compiles the wrong keymap.
    """
    return repo.ZMK_BUILD_ROOT / cfg.board.id / cfg.name


def zmk_image(cfg: Config) -> str:
    """The toolchain image tag for a board, keyed by the files that build it.

    Docker only rebuilds when the tag is missing, so the tag must change when
    the west manifest or the container recipe changes.
    """
    digest = hashlib.sha256()
    for path in (
        repo.ROOT / "config" / cfg.board.id / "west.yml",
        repo.DOCKER_ROOT / "Dockerfile",
        repo.DOCKER_ROOT / "zmk-build.py",
    ):
        digest.update(path.read_bytes())
    return f"keys-zmk-{cfg.board.id}:{digest.hexdigest()[:12]}"


def _ensure_image(job: Job, cfg: Config) -> None:
    manifest = f"config/{cfg.board.id}/west.yml"
    if not (repo.ROOT / manifest).is_file():
        raise RuntimeError(f"missing {manifest} — every ZMK board pins its ZMK version there")
    image = zmk_image(cfg)
    if job.run(["docker", "image", "inspect", image], check=False, echo=False, quiet=True) == 0:
        return
    job.emit(
        "step",
        title="Preparing the ZMK build image",
        hint="First build only: this downloads the ZMK toolchain and sources. Later builds reuse the image.",
    )
    job.run(
        [
            "docker", "build", "-t", image,
            "--build-arg", f"WEST_MANIFEST={manifest}",
            "-f", repo.DOCKER_ROOT / "Dockerfile",
            repo.ROOT,
        ]
    )


def _build_zmk(job: Job, cfg: Config, targets: list[str]) -> None:
    if not detect.tool("docker"):
        raise RuntimeError("Docker is not installed — ZMK firmware is built in a container")
    if job.run(["docker", "info"], check=False, echo=False, quiet=True) != 0:
        raise RuntimeError("Docker is not running — start it and build again")

    _ensure_image(job, cfg)
    zmk: Zmk = cfg.board.zmk
    shields = dict(zmk.shields)
    out = firmware.out_dir(cfg.board.id, cfg.name)
    out.mkdir(parents=True, exist_ok=True)
    build_cache = zmk_build_cache(cfg)
    build_cache.mkdir(parents=True, exist_ok=True)
    name = f"keys-build-{job.id}"

    job.emit("step", title=f"Compiling {cfg.title}", hint="The first compile of each image takes a few minutes; later ones are incremental.")
    job.run(
        [
            "docker", "run", "--rm", "--name", name,
            "-v", f"{repo.CONFIG_ROOT}:/keymaps:ro",           # the keymap being built
            "-v", f"{build_cache}:/work/build",                # west build trees, kept between builds
            "-v", f"{out}:/out",                               # where the .uf2 files land
            "-e", f"ZMK_CONFIG=/keymaps/{cfg.board.id}/{cfg.name}",
            "-e", f"ZMK_BOARD={zmk.board}",
            "-e", f"ZMK_SNIPPETS={' '.join(zmk.snippets)}",
            zmk_image(cfg),
            *(shields[t] for t in targets),
        ],
        cancel_cmd=["docker", "kill", name],  # killing the client would leave the container running
    )


# ---- QMK (upstream checkout + overlay) ---------------------------------------

def _build_qmk(job: Job, cfg: Config) -> None:
    if not detect.tool("qmk"):
        raise RuntimeError("The QMK CLI is not installed — see https://docs.qmk.fm/#/newbs")
    qmk = cfg.board.qmk
    cache = repo.QMK_CACHE

    job.emit("step", title="Updating QMK", hint="A shallow checkout of upstream master, cached in .cache/qmk.")
    if (cache / ".git").is_dir():
        job.run(["git", "-C", cache, "fetch", "--depth", "1", "origin", "master"])
        job.run(["git", "-C", cache, "reset", "--hard", "origin/master"])
    else:
        job.run(["git", "clone", "--depth", "1", QMK_REPO, cache])
    if qmk.submodules:
        job.run(["git", "-C", cache, "submodule", "update", "--init", "--depth", "1", *qmk.submodules])

    # Overlay the variant as a QMK keymap named after it, next to the stock
    # keymaps for the keyboard (keyboards/crkbd/keymaps/<variant>).
    keymap_dir = cache / "keyboards" / qmk.keyboard.split("/")[0] / "keymaps" / cfg.name
    shutil.rmtree(keymap_dir, ignore_errors=True)
    keymap_dir.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(cfg.directory, keymap_dir, ignore=shutil.ignore_patterns(".*", *qmk.exclude))

    job.emit("step", title=f"Compiling {qmk.keyboard}:{cfg.name}")
    job.run(["qmk", "compile", "-kb", qmk.keyboard, "-km", cfg.name], cwd=cache)

    name = firmware.artifact_name(cfg, cfg.board.targets[0].id)
    source = next((p for p in (cache / ".build" / name, cache / name) if p.is_file()), None)
    if source is None:
        raise RuntimeError(f"qmk finished without producing {name}")
    out = firmware.out_dir(cfg.board.id, cfg.name)
    out.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, out / name)


# ---- command line ------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    from .console import cli

    parser = argparse.ArgumentParser(prog="python3 -m keys build", description="Compile firmware for one config.")
    parser.add_argument("config", help="a config slug such as lily58-v2 (see `python3 -m keys configs`)")
    parser.add_argument("targets", nargs="*", help="only these targets, e.g. left (default: every image)")
    args = parser.parse_args(argv)
    return cli("build", args.config, lambda job, cfg: run(job, cfg, args.targets))


if __name__ == "__main__":
    sys.exit(main())
