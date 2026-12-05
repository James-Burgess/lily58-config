"""The command-line front-end: turns job events into terminal output.

Each module's `main()` builds a Job with a Console attached and calls the same
engine function the web API calls, so the terminal shows exactly the steps the
web wizard shows.
"""

from __future__ import annotations

import sys

from . import configs, firmware
from .jobs import Cancelled, CommandError, Event, Job

OK = "32"
WARN = "33"
ERROR = "31"
BOLD = "1"
DIM = "90"
CYAN = "36"


class Console:
    def __init__(self, stream=None):
        self.stream = stream or sys.stdout
        self.color = hasattr(self.stream, "isatty") and self.stream.isatty()
        self._pending = False  # a "waiting…" line is still open

    def paint(self, code: str, text: str) -> str:
        return f"\033[{code}m{text}\033[0m" if self.color else text

    def _close_pending(self) -> None:
        if self._pending:
            self._pending = False
            self.stream.write("\n")

    def line(self, text: str = "") -> None:
        self._close_pending()
        self.stream.write(text + "\n")

    def ask(self, prompt: str) -> bool:
        self._close_pending()
        try:
            answer = input(prompt)
        except EOFError:
            return False
        return answer.strip().lower() in ("", "y", "yes")

    def error(self, message: str) -> None:
        self.line(self.paint(ERROR, "✗ " + message))

    def event(self, ev: Event) -> None:
        d = ev.data
        if ev.type == "command":
            self.line(self.paint(DIM, "$ " + d["cmd"]))
        elif ev.type == "output":
            self.line(d["line"])
        elif ev.type == "step":
            self.line()
            self.line(self.paint(BOLD, f"── {d['title']} ──"))
            if d.get("hint"):
                self.line(self.paint(DIM, "  " + d["hint"]))
        elif ev.type == "wait":
            self.line(f"  {self.paint(CYAN, '»')} {d.get('instruction', '')}")
            self.stream.write(self.paint(DIM, "  waiting for the board…"))
            self.stream.flush()
            self._pending = True
        elif ev.type == "detected":
            self._close_pending()
            self.line(self.paint(OK, f"  ✓ found {d['detail']}"))
        elif ev.type == "ok":
            self.line(self.paint(OK, "  ✓ " + d["message"]))
        elif ev.type == "info":
            self.line("  " + d["message"])
        elif ev.type == "warn":
            self.line(self.paint(WARN, "  ! " + d["message"]))
        elif ev.type == "timeout":
            self._close_pending()
            self.line(self.paint(ERROR, f"  ✗ no board appeared within {d.get('waited', '?')}s"))
            self.line("    " + d.get("hint", ""))
        elif ev.type == "error":
            self.error(d["message"])
        elif ev.type == "done":
            self.line()
            self.line(self.paint(OK, "✓ " + d.get("message", "done")))
        elif ev.type == "cancelled":
            self.line("cancelled")
        self.stream.flush()


def cli(kind: str, slug: str, engine) -> int:
    """Run `engine(job, cfg)` in the foreground, printing its events. Returns an exit status."""
    try:
        cfg = configs.require(slug)
    except configs.ConfigError as err:
        print(f"error: {err}", file=sys.stderr)
        return 2

    console = Console()
    job = Job(kind, f"{kind} {cfg.title}", slug, on_event=console.event)
    try:
        engine(job, cfg)
    except KeyboardInterrupt:
        job.cancel()
        console.line("aborted")
        return 130
    except Cancelled:
        console.line("cancelled")
        return 130
    except (CommandError, RuntimeError, LookupError, ValueError, firmware.StaleFirmware) as err:
        console.error(str(err))
        return 1
    return 0
