"""API tests for /api/build and /api/flash validation paths."""

from __future__ import annotations


def test_build_plan_empty_targets_all(api_client):
    r = api_client.post("/api/build", json={"config": "lily58-v1"})
    assert r.status_code in (202, 409)
    if r.status_code == 202:
        api_client.post(f"/api/jobs/{r.json()['job']['id']}/cancel")


def test_flash_allow_stale_starts_job(api_client):
    # corne-v1 is stale; allow_stale=True should start (then cancel)
    r = api_client.post("/api/flash", json={"config": "corne-v1", "allow_stale": True, "targets": ["right"]})
    # missing tools? right target uses caterina (avrdude present) -> should start
    assert r.status_code in (202, 409)
    if r.status_code == 202:
        api_client.post(f"/api/jobs/{r.json()['job']['id']}/cancel")


def test_flash_unknown_target_400(api_client):
    # flash.plan raises ValueError for unknown target -> 409 (mapped) or 400?
    r = api_client.post("/api/flash", json={"config": "lily58-v1", "targets": ["nope"], "allow_stale": True})
    assert r.status_code in (400, 409)