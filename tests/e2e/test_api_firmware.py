"""API tests for /api/firmware — including 'find built files'."""

from __future__ import annotations

import json
from pathlib import Path

import pytest


def test_firmware_status_shape(api_client):
    r = api_client.get("/api/firmware", params={"config": "lily58-v1"})
    assert r.status_code == 200
    data = r.json()
    for key in ("config", "board", "variant", "firmware", "built", "stale", "ready", "artifacts", "targets", "tools"):
        assert key in data


def test_lily_v1_is_built_and_ready(api_client):
    r = api_client.get("/api/firmware", params={"config": "lily58-v1"})
    data = r.json()
    assert data["built"] is True
    assert data["stale"] is False
    assert data["ready"] is True


def test_corne_v1_is_stale(api_client):
    r = api_client.get("/api/firmware", params={"config": "corne-v1"})
    data = r.json()
    assert data["built"] is True
    assert data["stale"] is True


def test_firmware_artifacts_have_sizes(api_client):
    r = api_client.get("/api/firmware", params={"config": "lily58-v1"})
    arts = r.json()["artifacts"]
    assert len(arts) >= 1
    for a in arts:
        assert "name" in a and "size" in a and "targets" in a
    # at least one non-zero size (found built file)
    assert any(a["size"] for a in arts)


def test_firmware_targets_listed(api_client):
    r = api_client.get("/api/firmware", params={"config": "lily58-v1"})
    targets = r.json()["targets"]
    ids = [t["id"] for t in targets]
    assert "left" in ids and "right" in ids


def test_firmware_tools_present(api_client):
    r = api_client.get("/api/firmware", params={"config": "lily58-v1"})
    tools = r.json()["tools"]
    assert isinstance(tools, dict)
    assert "docker" in tools


def test_firmware_missing_config_422(api_client):
    r = api_client.get("/api/firmware")
    assert r.status_code == 422


def test_find_built_files_isolated(isolated_client):
    """Create a manifest + artifact in a temp firmware root and verify the API finds them."""
    client, root = isolated_client
    import hashlib
    from keys import configs, firmware, repo

    cfg = configs.require("corne-v1")
    out = repo.FIRMWARE_ROOT / cfg.board.id / cfg.name
    out.mkdir(parents=True, exist_ok=True)
    # artifact
    art = out / firmware.artifact_name(cfg, "left")
    art.write_bytes(b"hello firmware")
    # manifest
    firmware.write_manifest(cfg, root=repo.FIRMWARE_ROOT)

    r = client.get("/api/firmware", params={"config": "corne-v1"})
    assert r.status_code == 200
    data = r.json()
    assert data["built"] is True
    assert data["stale"] is False
    assert data["ready"] is True
    assert any(a["name"] == art.name and a["size"] == len(b"hello firmware") for a in data["artifacts"])


def test_stale_detection_isolated(isolated_client):
    client, root = isolated_client
    from keys import configs, firmware, repo

    cfg = configs.require("corne-v1")
    out = repo.FIRMWARE_ROOT / cfg.board.id / cfg.name
    out.mkdir(parents=True, exist_ok=True)
    art = out / firmware.artifact_name(cfg, "left")
    art.write_bytes(b"x")
    firmware.write_manifest(cfg, root=repo.FIRMWARE_ROOT)
    # tamper manifest digest
    mp = firmware.manifest_path(cfg, root=repo.FIRMWARE_ROOT)
    m = json.loads(mp.read_text())
    m["digest"] = "deadbeef"
    mp.write_text(json.dumps(m))

    r = client.get("/api/firmware", params={"config": "corne-v1"})
    data = r.json()
    assert data["built"] is True
    assert data["stale"] is True
    # ready tracks artifact presence, not staleness
    assert data["ready"] is True


def test_not_built_isolated(isolated_client):
    client, root = isolated_client
    r = client.get("/api/firmware", params={"config": "corne-v1"})
    data = r.json()
    assert data["built"] is False
    assert data["ready"] is False