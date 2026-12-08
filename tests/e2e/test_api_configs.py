"""API tests for /api/configs."""

from __future__ import annotations


def test_configs_shape(api_client):
    r = api_client.get("/api/configs")
    assert r.status_code == 200
    data = r.json()
    assert "configs" in data and "defaults" in data
    assert isinstance(data["configs"], list)
    assert len(data["configs"]) >= 3


def test_config_has_expected_fields(api_client):
    r = api_client.get("/api/configs")
    cfg = r.json()["configs"][0]
    for key in ("slug", "board", "boardLabel", "name", "title", "dir", "files"):
        assert key in cfg
    assert "keymap" in cfg["files"]


def test_defaults_present(api_client):
    r = api_client.get("/api/configs")
    defaults = r.json()["defaults"]
    assert defaults.get("lily58") == "lily58-v1"
    assert defaults.get("corne") == "corne-v1"


def test_configs_include_lily_and_corne(api_client):
    r = api_client.get("/api/configs")
    boards = {c["board"] for c in r.json()["configs"]}
    assert "lily58" in boards
    assert "corne" in boards