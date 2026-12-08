"""The web editor: a FastAPI app over the facades in this package.

    python3 -m keys              # http://127.0.0.1:8787
    python3 -m keys serve        # same

Routes
    /                         landing page — pick a config
    /lily/…  /corne/…         the static keymap editors (editor/public, editor/corne/public)
    /shared/…                 editor modules shared by both (the firmware panel)
    /api/docs                 interactive API reference

    GET  /api/configs                         discovered configs + per-board defaults
    GET  /api/{keymap,conf,layout}?config=    read one file of a config
    POST /api/{keymap,conf,layout}?config=    save it
    GET  /api/firmware?config=                what is built, is it stale, what can be flashed
    GET  /api/status?config=                  connected hardware + firmware state
    POST /api/build                           {config, targets?}        → starts a job
    POST /api/flash                           {config, targets?, allow_stale?} → starts a job
    GET  /api/jobs/current                    the running job, if any (to re-attach after a reload)
    GET  /api/jobs/{id}                       job state
    GET  /api/jobs/{id}/events                server-sent events: everything so far, then live
    POST /api/jobs/{id}/cancel

Binds to loopback only. Every handler is a thin wrapper over a function that
the command line calls too.
"""

from __future__ import annotations

import os
import sys

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import build, configs, firmware, flash, repo, status
from .jobs import BusyError, Runner

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8787"))

LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "[::1]")

app = FastAPI(title="keys", docs_url="/api/docs", openapi_url="/api/openapi.json", version="1")
jobs = Runner()

# ---- static clients ----------------------------------------------------------

LANDING = repo.EDITOR_ROOT / "landing.html"
app.mount("/lily", StaticFiles(directory=repo.EDITOR_ROOT / "public", html=True), name="lily")
app.mount("/corne", StaticFiles(directory=repo.EDITOR_ROOT / "corne" / "public", html=True), name="corne")
app.mount("/shared", StaticFiles(directory=repo.EDITOR_ROOT / "shared"), name="shared")


@app.middleware("http")
async def no_cache_editor(request, call_next):
    # The editors are unbundled ES modules; a stale cached module breaks imports.
    response = await call_next(request)
    if request.url.path.startswith(("/lily", "/corne", "/shared")):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.get("/", include_in_schema=False)
def landing() -> FileResponse:
    return FileResponse(LANDING, headers={"Cache-Control": "no-store"})


@app.get("/favicon.png", include_in_schema=False)
def favicon() -> FileResponse:
    return FileResponse(repo.EDITOR_ROOT / "favicon.png", media_type="image/png")


@app.get("/logo.webp", include_in_schema=False)
def logo() -> FileResponse:
    return FileResponse(repo.EDITOR_ROOT / "logo.webp", media_type="image/webp")


# ---- guard: only pages served from this origin may change anything -----------

@app.middleware("http")
async def same_origin_only(request: Request, call_next):
    """Loopback is not a security boundary on its own — any website open in the
    browser can send requests to 127.0.0.1. Refuse anything that is not
    same-origin: the Host must be loopback (stops DNS rebinding) and a state-
    changing request must carry our own Origin (or none, i.e. curl)."""
    host = (request.headers.get("host") or "").split(":")[0]
    if host not in LOOPBACK_HOSTS:
        return JSONResponse({"error": "refusing non-loopback Host header"}, status_code=403)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if origin and origin != f"{request.url.scheme}://{request.headers.get('host')}":
            return JSONResponse({"error": "refusing cross-origin request"}, status_code=403)
    return await call_next(request)


# ---- configs -------------------------------------------------------------------

@app.get("/api/configs")
def list_configs() -> dict:
    return configs.to_json()


@app.get("/api/firmware")
def firmware_state(config: str) -> dict:
    cfg = _config(config)
    return {**firmware.status(cfg), "tools": status.tools(cfg)}


@app.get("/api/status")
def hardware_status(config: str) -> dict:
    return status.snapshot(_config(config))


@app.get("/api/jobs/current")
def current_job() -> dict | None:
    job = jobs.current
    return job.to_dict() if job else None


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str) -> dict:
    job = jobs.get(job_id) or _missing(job_id)
    return {**job.to_dict(), "events": [e.to_dict() for e in job.events]}


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict:
    job = jobs.get(job_id) or _missing(job_id)
    job.cancel()
    return {"ok": True, "job": job.to_dict()}


@app.get("/api/jobs/{job_id}/events")
def job_events(job_id: str) -> StreamingResponse:
    job = jobs.get(job_id) or _missing(job_id)
    return StreamingResponse(
        job.frames(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class BuildRequest(BaseModel):
    config: str
    targets: list[str] = []


class FlashRequest(BaseModel):
    config: str
    targets: list[str] = []
    allow_stale: bool = False


@app.post("/api/build", status_code=202)
def start_build(req: BuildRequest) -> dict:
    cfg = _config(req.config)
    try:
        build.plan(cfg, req.targets)
        job = jobs.start("build", f"Build {cfg.title}", cfg.slug, lambda job: build.run(job, cfg, req.targets))
    except BusyError as err:
        raise HTTPException(409, str(err))
    except ValueError as err:
        raise HTTPException(400, str(err))
    return {"job": job.to_dict()}


@app.post("/api/flash", status_code=202)
def start_flash(req: FlashRequest) -> dict:
    cfg = _config(req.config)
    try:
        targets = [t.id for t in flash.plan(cfg, req.targets)]
        firmware.require_ready(cfg, targets, req.allow_stale)
        missing = flash.missing_tools(cfg, targets)
        if missing:
            raise ValueError(f"missing {', '.join(missing)} — install it with Homebrew")
        job = jobs.start("flash", f"Flash {cfg.title}", cfg.slug, lambda job: flash.run(job, cfg, targets, req.allow_stale))
    except BusyError as err:
        raise HTTPException(409, str(err))
    except (ValueError, firmware.StaleFirmware, LookupError) as err:
        raise HTTPException(409, str(err))
    return {"job": job.to_dict()}


# ---- config files ---------------------------------------------------------------

@app.get("/api/{role}")
def read_file(role: str, config: str | None = None) -> dict:
    if role not in ("keymap", "conf", "layout"):
        raise HTTPException(404, "not found")
    cfg = _config(config, role)
    if role not in cfg.files:
        raise HTTPException(404, f'config "{cfg.title}" has no "{role}" file')
    return {"path": cfg.files[role], "text": configs.read(cfg, role)}


@app.post("/api/{role}")
async def write_file(role: str, config: str | None = None, request: Request = None) -> dict:
    if role not in ("keymap", "conf", "layout"):
        raise HTTPException(404, "not found")
    cfg = _config(config, role)
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "invalid JSON body")
    if not isinstance(body, dict):
        raise HTTPException(400, "invalid JSON body")
    text = body.get("text")
    if not isinstance(text, str):
        raise HTTPException(400, "missing text")
    try:
        size = configs.write(cfg, role, text)
    except configs.ConfigError as err:
        raise HTTPException(400, str(err))
    return {"ok": True, "bytes": size}


def _config(slug: str | None, role: str | None = None):
    """Resolve a config slug; without one, the first config that has `role`."""
    if not slug:
        slug = next((c.slug for c in configs.discover() if role in c.files), None)
    cfg = configs.get(slug) if slug else None
    if not cfg:
        raise HTTPException(404, f"unknown config: {slug}")
    return cfg


def _missing(job_id: str):
    raise HTTPException(404, f"unknown job: {job_id}")


# ---- serve ------------------------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if args and args[0] in ("-h", "--help"):
        print("usage: python3 -m keys serve        # web editor on http://127.0.0.1:8787 (HOST, PORT env)")
        return 0
    import uvicorn

    print(f"keys → http://{HOST}:{PORT}")
    for cfg in configs.discover():
        print(f"  {cfg.title:<22} http://{HOST}:{PORT}{cfg.board.editor}?config={cfg.slug}")
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
