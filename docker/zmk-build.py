#!/usr/bin/env python3
"""Build ZMK shields inside the toolchain image (its entrypoint).

    zmk-build.py <shield>...        e.g. zmk-build.py lily58_left lily58_right

Settings come from the environment, which `keys build` sets when it runs the
container:

    ZMK_CONFIG   folder holding the keymap + .conf being built
    ZMK_BOARD    west board id, e.g. nice_nano//zmk
    OUT          folder the finished <shield>.uf2 files are copied to
    WORKSPACE    the west workspace (default /work); build trees live in
                 <WORKSPACE>/build/<shield> and are kept between builds
"""

import os
import shutil
import subprocess
import sys


def main(shields: list[str]) -> int:
    workspace = os.environ.get("WORKSPACE", "/work")
    out = os.environ.get("OUT", "/out")
    config = os.environ["ZMK_CONFIG"]
    board = os.environ["ZMK_BOARD"]
    os.makedirs(out, exist_ok=True)

    for shield in shields:
        build_dir = os.path.join(workspace, "build", shield)
        print(f"\n==> {shield} ({board}) — {config}", flush=True)
        subprocess.run(
            [
                "west", "build",
                "-s", "zmk/app",
                "-d", build_dir,
                "-b", board,
                "-p", "auto",
                "--",
                f"-DSHIELD={shield}",
                f"-DZMK_CONFIG={config}",
            ],
            check=True,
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
