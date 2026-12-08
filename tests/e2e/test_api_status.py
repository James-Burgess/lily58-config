"""API tests for /api/status."""

from __future__ import annotations


def test_status_shape(api_client):
    r = api_client.get("/api/status", params={"config": "lily58-v1"})
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, dict)


def test_status_missing_config_422(api_client):
    r = api_client.get("/api/status")
    assert r.status_code == 422