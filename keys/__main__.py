"""Command-line entry point.

    python3 -m keys                 # serve the web editor (http://127.0.0.1:8787)
    python3 -m keys serve           # same
    python3 -m keys configs         # list every config under config/
    python3 -m keys build <config>  # compile firmware
    python3 -m keys flash <config>  # walk through flashing it
    python3 -m keys status          # what is connected, what is built

Each command is `keys/<name>.py`'s `main()`, so `python3 -m keys.build …` works too.
"""

from __future__ import annotations

import sys

USAGE = """usage: python3 -m keys <command>

  serve            run the web editor on http://127.0.0.1:8787 (default)
  configs          list every config under config/
  build <config>   compile firmware — e.g. build lily58-v2
  flash <config>   flash it to the board — e.g. flash lily58-v2 left
  status           what is connected, what is built
"""

COMMANDS = ("serve", "configs", "build", "flash", "status", "studio")


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args and args[0] in ("-h", "--help"):
        print(USAGE)
        return 0
    if args and args[0] not in COMMANDS:
        print(f"unknown command: {args[0]}", file=sys.stderr)
        print(USAGE, file=sys.stderr)
        return 2
    command = args[0] if args else "serve"
    rest = args[1:]

    if command == "serve":
        from . import web

        return web.main(rest)
    module = __import__(f"keys.{command}", fromlist=["main"])
    return module.main(rest)


if __name__ == "__main__":
    raise SystemExit(main())
