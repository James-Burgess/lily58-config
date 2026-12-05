"""Long-running work — a build, a flash — as a job that streams events.

One object drives both front-ends:

  * the web editor subscribes to `job.frames()` (server-sent events);
  * the command line sets `job.on_event` and prints each event as it arrives.

An engine (`build.run`, `flash.run`) is an ordinary function handed a Job. It
reports progress with `job.emit(...)` and runs external tools with
`job.run(cmd)`, which streams their output and kills them if the job is
cancelled. So the CLI and the API execute exactly the same code.
"""

from __future__ import annotations

import json
import os
import re
import shlex
import signal
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass
from typing import Callable, Iterator

RUNNING = "running"
DONE = "done"
FAILED = "failed"
CANCELLED = "cancelled"


class Cancelled(Exception):
    """The job was cancelled."""


class BusyError(Exception):
    """Another job is already running."""


class CommandError(Exception):
    """An external tool exited with an error."""


@dataclass(frozen=True)
class Event:
    seq: int
    ts: float
    type: str
    data: dict

    def to_dict(self) -> dict:
        return {"seq": self.seq, "ts": self.ts, "type": self.type, **self.data}


ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]")


def _plain(line: str) -> str:
    """Drop terminal colour codes — the web log shows plain text."""
    return ANSI.sub("", line)


def _kill_tree(proc: subprocess.Popen) -> None:
    """Terminate a process and everything it spawned (it leads its own session)."""
    for sig in (signal.SIGTERM, signal.SIGKILL):
        if proc.poll() is not None:
            return
        try:
            os.killpg(proc.pid, sig)
        except OSError:
            return
        try:
            proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            continue


class Job:
    def __init__(self, kind: str, title: str, config: str | None = None, on_event: Callable[[Event], None] | None = None):
        self.id = uuid.uuid4().hex[:10]
        self.kind = kind
        self.title = title
        self.config = config
        self.on_event = on_event

        self.status = RUNNING
        self.events: list[Event] = []
        self.result: dict | None = None
        self.error: str | None = None
        self.started = time.time()
        self.ended: float | None = None

        self._cond = threading.Condition()
        self._cancel = threading.Event()
        self._proc: subprocess.Popen | None = None
        self._cancel_cmd: list[str] | None = None

    # ---- progress -------------------------------------------------------------

    def emit(self, type: str, **data) -> None:
        with self._cond:
            event = Event(len(self.events), time.time(), type, data)
            self.events.append(event)
            self._cond.notify_all()
        if self.on_event:
            self.on_event(event)

    # ---- cancellation ---------------------------------------------------------

    @property
    def cancelled(self) -> bool:
        return self._cancel.is_set()

    def check(self) -> None:
        """Raise Cancelled if the job was cancelled — call inside wait loops."""
        if self.cancelled:
            raise Cancelled()

    def sleep(self, seconds: float) -> None:
        """Sleep, but wake immediately when cancelled."""
        self._cancel.wait(seconds)
        self.check()

    def cancel(self) -> None:
        self._cancel.set()
        with self._cond:
            self._cond.notify_all()
        cancel_cmd, proc = self._cancel_cmd, self._proc
        if cancel_cmd:  # e.g. stop a container whose `docker run` client we are about to kill
            try:
                subprocess.run(cancel_cmd, capture_output=True, timeout=15)
            except (OSError, subprocess.SubprocessError):
                pass
        if proc is not None:
            _kill_tree(proc)

    # ---- external tools -------------------------------------------------------

    def run(
        self,
        cmd: list,
        *,
        cwd=None,
        env: dict | None = None,
        check: bool = True,
        cancel_cmd: list[str] | None = None,
        echo: bool = True,
        quiet: bool = False,
    ) -> int:
        """Run a command, streaming each output line as an `output` event.

        Raises Cancelled if the job is cancelled while it runs, and CommandError
        when the command fails (unless check=False). Returns the exit status.
        `quiet` swallows the output — for probes such as `docker info`.
        """
        self.check()
        cmd = [str(part) for part in cmd]
        if echo:
            self.emit("command", cmd=shlex.join(cmd))
        if quiet:
            try:
                proc = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, start_new_session=True)
            except OSError as err:
                raise CommandError(f"could not run {cmd[0]}: {err}") from err
            self.check()
            if check and proc.returncode != 0:
                raise CommandError(f"{cmd[0]} exited with status {proc.returncode}")
            return proc.returncode
        proc = subprocess.Popen(
            cmd,
            cwd=cwd,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            errors="replace",
            bufsize=1,
            start_new_session=True,
        )
        self._proc, self._cancel_cmd = proc, cancel_cmd
        try:
            if self.cancelled:  # cancelled between spawn and registration
                _kill_tree(proc)
            assert proc.stdout is not None
            for line in proc.stdout:
                if self.cancelled:
                    break
                self.emit("output", line=_plain(line.rstrip("\r\n")))
            proc.wait()
        finally:
            self._proc, self._cancel_cmd = None, None
        self.check()
        if check and proc.returncode != 0:
            raise CommandError(f"{cmd[0]} exited with status {proc.returncode}")
        return proc.returncode

    # ---- lifecycle ------------------------------------------------------------

    def finish(self, status: str, result: dict | None = None, error: str | None = None) -> None:
        self.status = status
        self.result = result
        self.error = error
        self.ended = time.time()
        with self._cond:
            self._cond.notify_all()

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "kind": self.kind,
            "title": self.title,
            "config": self.config,
            "status": self.status,
            "started": self.started,
            "ended": self.ended,
            "error": self.error,
            "result": self.result,
            "event_count": len(self.events),
        }

    # ---- live stream ----------------------------------------------------------

    def frames(self, heartbeat: float = 15.0) -> Iterator[str]:
        """Server-sent event frames: the backlog first, then live events until the job ends."""
        seq = 0
        while True:
            with self._cond:
                timed_out = False
                if seq >= len(self.events):
                    if self.ended is not None:
                        return
                    timed_out = not self._cond.wait(heartbeat)
            if seq < len(self.events):
                yield f"data: {json.dumps(self.events[seq].to_dict())}\n\n"
                seq += 1
            elif timed_out:
                yield ": keep-alive\n\n"


class Runner:
    """Runs one job at a time — two flashes or two builds must never overlap."""

    def __init__(self, history: int = 50):
        self._lock = threading.Lock()
        self._jobs: dict[str, Job] = {}
        self._current: Job | None = None
        self._history = history

    @property
    def current(self) -> Job | None:
        with self._lock:
            return self._current

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def all(self) -> list[Job]:
        with self._lock:
            return sorted(self._jobs.values(), key=lambda j: j.started, reverse=True)

    def start(self, kind: str, title: str, config: str, run: Callable[[Job], dict | None]) -> Job:
        """Start `run(job)` on a background thread. BusyError if a job is already running."""
        with self._lock:
            if self._current is not None:
                raise BusyError(f"{self._current.title} is already running")
            job = Job(kind, title, config)
            self._jobs[job.id] = job
            self._current = job
        threading.Thread(target=self._execute, args=(job, run), daemon=True, name=f"keys-{job.id}").start()
        return job

    def cancel(self, job_id: str) -> Job:
        with self._lock:
            job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(job_id)
        job.cancel()
        return job

    def _execute(self, job: Job, run: Callable[[Job], dict | None]) -> None:
        try:
            job.check()
            job.finish(DONE, result=run(job) or {})
        except Cancelled:
            job.emit("cancelled")
            job.finish(CANCELLED)
        except Exception as err:  # the engine decides the message; keep the traceback in the console
            job.emit("error", message=str(err))
            job.finish(FAILED, error=str(err))
        finally:
            with self._lock:
                self._current = None
                for old in sorted(self._jobs.values(), key=lambda j: j.started)[:-self._history]:
                    if old is not job:
                        del self._jobs[old.id]
