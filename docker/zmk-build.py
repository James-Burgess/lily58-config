#!/usr/bin/env python3
"""Build ZMK shields inside the toolchain image (its entrypoint).

    zmk-build.py <shield>...        e.g. zmk-build.py lily58_left lily58_right

Settings come from the environment, which `keys build` sets when it runs the
container:

    ZMK_CONFIG   folder holding the keymap + .conf being built
    ZMK_BOARD    west board id, e.g. nice_nano//zmk
    ZMK_SNIPPETS space-separated ZMK snippets, e.g. studio-rpc-usb-uart
    OUT          folder the finished <shield>.uf2 files are copied to
    WORKSPACE    the west workspace (default /work); build trees live in
                 <WORKSPACE>/build/<shield> and are kept between builds
"""

import os
import shutil
import subprocess
import sys


def cached_value(build_dir: str, name: str) -> str | None:
    """A `CACHED_<name>` value from the build tree's CMake cache, if present."""
    try:
        with open(os.path.join(build_dir, "CMakeCache.txt"), encoding="utf-8") as cache:
            for line in cache:
                if line.startswith(f"CACHED_{name}:"):
                    return line.split("=", 1)[1].strip()
    except OSError:
        return None
    return None


def cached_config(build_dir: str) -> str | None:
    """The ZMK_CONFIG path the build tree was configured with, if it has one."""
    return cached_value(build_dir, "ZMK_CONFIG")


def _snippet_set(value: str | None) -> list[str]:
    return sorted(s for s in (value or "").split(";") if s)


def pristine_mode(
    build_dir: str, config: str, snippets: list[str] | tuple[str, ...] = ()
) -> str:
    """`west build -p` mode for this tree.

    ZMK and Zephyr pin the first ZMK_CONFIG and SNIPPET they are configured
    with; later values are ignored with a warning. `-p auto` only notices a
    changed board or application, so pristine the tree when either differs.
    """
    previous_config = cached_config(build_dir)
    if previous_config and previous_config != config:
        return "always"
    previous_snippets = cached_value(build_dir, "SNIPPET")
    if previous_snippets is not None and _snippet_set(previous_snippets) != _snippet_set(
        ";".join(snippets)
    ):
        return "always"
    return "auto"


def main(shields: list[str]) -> int:
    workspace = os.environ.get("WORKSPACE", "/work")
    out = os.environ.get("OUT", "/out")
    config = os.environ["ZMK_CONFIG"]
    board = os.environ["ZMK_BOARD"]
    snippets = os.environ.get("ZMK_SNIPPETS", "").split()
    os.makedirs(out, exist_ok=True)

    for shield in shields:
        build_dir = os.path.join(workspace, "build", shield)
        print(f"\n==> {shield} ({board}) — {config}", flush=True)
        cmd = [
            "west", "build",
            "-s", "zmk/app",
            "-d", build_dir,
            "-b", board,
            "-p", pristine_mode(build_dir, config, snippets),
            "--",
            f"-DSHIELD={shield}",
            f"-DZMK_CONFIG={config}",
        ]
        for snippet in snippets:
            cmd.insert(cmd.index("--") + 1, f"-DSNIPPET={snippet}")
        subprocess.run(cmd, check=True)
        built_with = cached_config(build_dir)
        built_snippets = cached_value(build_dir, "SNIPPET")
        if built_with != config or _snippet_set(built_snippets) != _snippet_set(
            ";".join(snippets)
        ):
            sys.exit(
                f"!! {build_dir} built with {built_with} {built_snippets}, "
                f"expected {config} {';'.join(snippets)}"
            )
        image = os.path.join(build_dir, "zephyr", "zmk.uf2")
        if not os.path.isfile(image):
            sys.exit(f"!! west build finished but {image} is missing")
        target = os.path.join(out, f"{shield}.uf2")
        shutil.copyfile(image, target)
        print(f"    wrote {target}", flush=True)
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("usage: zmk-build.py <shield>...")
    raise SystemExit(main(sys.argv[1:]))
