"""Shared fixtures for the website end-to-end tests."""

from __future__ import annotations

import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="session")
def live_server():
    """A real `python3 -m keys serve` process for the browser tests."""
    port = _free_port()
    env = {**os.environ, "HOST": "127.0.0.1", "PORT": str(port)}
    proc = subprocess.Popen(
        [sys.executable, "-m", "keys", "serve"],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    base = f"http://127.0.0.1:{port}"
    deadline = time.time() + 15
    import urllib.request
    while time.time() < deadline:
        try:
            urllib.request.urlopen(base + "/api/configs", timeout=1)
            break
        except Exception:
            time.sleep(0.2)
    else:
        proc.terminate()
        raise RuntimeError("server did not start")
    yield base
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()


@pytest.fixture(scope="session")
def browser():
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


@pytest.fixture
def page(browser, live_server):
    p = browser.new_page()
    p.set_default_timeout(10000)
    yield p, live_server
    p.close()


@pytest.fixture
def api_client():
    """TestClient against the real repo (read-only / validation tests)."""
    from fastapi.testclient import TestClient

    from keys import web

    return TestClient(web.app, base_url="http://127.0.0.1")


@pytest.fixture
def isolated_client(tmp_path, monkeypatch):
    """TestClient with ROOT/CONFIG_ROOT/FIRMWARE_ROOT pointed at a temp copy."""
    from fastapi.testclient import TestClient

    from keys import repo, web

    root = tmp_path / "repo"
    root.mkdir()
    (root / "editor").mkdir()
    shutil.copytree(ROOT / "config", root / "config")
    shutil.copytree(ROOT / "editor", root / "editor", dirs_exist_ok=True)
    (root / ".build" / "firmware").mkdir(parents=True, exist_ok=True)

    monkeypatch.setattr(repo, "ROOT", root)
    monkeypatch.setattr(repo, "CONFIG_ROOT", root / "config")
    monkeypatch.setattr(repo, "BUILD_ROOT", root / ".build")
    monkeypatch.setattr(repo, "FIRMWARE_ROOT", root / ".build" / "firmware")
    monkeypatch.setattr(repo, "ZMK_BUILD_ROOT", root / ".build" / "zmk")
    monkeypatch.setattr(repo, "CACHE_ROOT", root / ".cache")
    monkeypatch.setattr(repo, "QMK_CACHE", root / ".cache" / "qmk")
    monkeypatch.setattr(repo, "EDITOR_ROOT", root / "editor")
    monkeypatch.setattr(repo, "DOCKER_ROOT", root / "docker")
    # docker root may not exist in tmp; point at real docker for image-tag tests (not needed here)
    monkeypatch.setattr(repo, "DOCKER_ROOT", ROOT / "docker")

    # rebuild module-level constants that were cached at import
    import keys.configs as configs_mod
    import keys.firmware as firmware_mod

    # configs.discover uses repo.CONFIG_ROOT dynamically; firmware uses root param. OK.

    return TestClient(web.app, base_url="http://127.0.0.1"), root