"""Same-origin / loopback guard tests."""

from __future__ import annotations


def test_non_loopback_host_403(api_client):
    r = api_client.get("/api/configs", headers={"Host": "evil.example.com"})
    assert r.status_code == 403


def test_cross_origin_post_403(api_client):
    r = api_client.post(
        "/api/keymap",
        params={"config": "corne-v1"},
        json={"text": "x"},
        headers={"Origin": "http://evil.example.com"},
    )
    assert r.status_code == 403


def test_same_origin_post_allowed(api_client):
    # missing text -> 400, not 403
    r = api_client.post(
        "/api/keymap",
        params={"config": "corne-v1"},
        json={},
        headers={"Origin": "http://127.0.0.1"},
    )
    # TestClient default host is testserver; origin matches -> guard passes -> handler 400
    assert r.status_code == 400


def test_no_origin_post_allowed(api_client):
    r = api_client.post("/api/keymap", params={"config": "corne-v1"}, json={})
    assert r.status_code == 400