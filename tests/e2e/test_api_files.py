"""API tests for /api/{keymap,conf,layout} read/write."""

from __future__ import annotations

import pytest


def test_read_keymap(api_client):
    r = api_client.get("/api/keymap", params={"config": "lily58-v1"})
    assert r.status_code == 200
    data = r.json()
    assert "text" in data and "path" in data
    assert "zmk,keymap" in data["text"]


def test_read_conf(api_client):
    r = api_client.get("/api/conf", params={"config": "lily58-v1"})
    assert r.status_code == 200
    assert "CONFIG_" in r.json()["text"]


def test_read_layout(api_client):
    r = api_client.get("/api/layout", params={"config": "lily58-v1"})
    assert r.status_code == 200
    assert r.json()["text"].strip().startswith("{")


def test_corne_only_keymap(api_client):
    r = api_client.get("/api/conf", params={"config": "corne-v1"})
    assert r.status_code == 404
    r = api_client.get("/api/layout", params={"config": "corne-v1"})
    assert r.status_code == 404
    r = api_client.get("/api/keymap", params={"config": "corne-v1"})
    assert r.status_code == 200


def test_unknown_role_404(api_client):
    r = api_client.get("/api/foo", params={"config": "lily58-v1"})
    assert r.status_code == 404


def test_unknown_config_404(api_client):
    r = api_client.get("/api/keymap", params={"config": "does-not-exist"})
    assert r.status_code == 404


def test_missing_config_param_picks_default(api_client):
    # _config with no slug picks first config that has the role
    r = api_client.get("/api/keymap")
    assert r.status_code == 200


def test_write_keymap_guard_rejects_bad_content(api_client):
    r = api_client.post("/api/keymap", params={"config": "corne-v1"}, json={"text": "not a keymap"})
    assert r.status_code == 400
    assert "content looks wrong" in r.json()["detail"]


def test_write_missing_text_400(api_client):
    r = api_client.post("/api/keymap", params={"config": "corne-v1"}, json={})
    assert r.status_code == 400


def test_write_conf_guard(api_client):
    r = api_client.post("/api/conf", params={"config": "lily58-v1"}, json={"text": "no config here"})
    assert r.status_code == 400


def test_write_layout_guard(api_client):
    r = api_client.post("/api/layout", params={"config": "lily58-v1"}, json={"text": "not json"})
    assert r.status_code == 400


def test_write_roundtrip_isolated(isolated_client):
    client, root = isolated_client
    # read
    r = client.get("/api/keymap", params={"config": "corne-v1"})
    assert r.status_code == 200
    original = r.json()["text"]
    # write a valid (unchanged) keymap -> ok
    r = client.post("/api/keymap", params={"config": "corne-v1"}, json={"text": original})
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_write_invalid_json_body_400(api_client):
    r = api_client.post(
        "/api/keymap",
        params={"config": "corne-v1"},
        content="{not json",
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 400