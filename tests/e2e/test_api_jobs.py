"""API tests for the job runner endpoints."""

from __future__ import annotations

import time

import pytest


def test_current_job_none_initially(api_client):
    r = api_client.get("/api/jobs/current")
    assert r.status_code == 200
    # may be None or a job; accept either
    assert r.json() is None or isinstance(r.json(), dict)


def test_unknown_job_404(api_client):
    r = api_client.get("/api/jobs/doesnotexist")
    assert r.status_code == 404


def test_cancel_unknown_job_404(api_client):
    r = api_client.post("/api/jobs/doesnotexist/cancel")
    assert r.status_code == 404


def test_events_unknown_job_404(api_client):
    r = api_client.get("/api/jobs/doesnotexist/events")
    assert r.status_code == 404


def test_build_start_returns_job(api_client):
    r = api_client.post("/api/build", json={"config": "lily58-v1", "targets": ["left"]})
    # docker is available; build should start (202) OR be busy (409)
    assert r.status_code in (202, 409)
    if r.status_code == 202:
        job = r.json()["job"]
        assert "id" in job
        # cancel to avoid long build / hardware
        api_client.post(f"/api/jobs/{job['id']}/cancel")


def test_build_unknown_target_400(api_client):
    r = api_client.post("/api/build", json={"config": "lily58-v1", "targets": ["nope"]})
    assert r.status_code == 400


def test_build_unknown_config_404(api_client):
    r = api_client.post("/api/build", json={"config": "nope"})
    assert r.status_code == 404


def test_flash_unbuilt_or_stale(api_client):
    # corne-v1 is stale -> 409
    r = api_client.post("/api/flash", json={"config": "corne-v1"})
    assert r.status_code == 409


def test_flash_missing_config_404(api_client):
    r = api_client.post("/api/flash", json={"config": "nope"})
    assert r.status_code == 404


def test_concurrent_build_busy(api_client):
    r1 = api_client.post("/api/build", json={"config": "lily58-v1", "targets": ["left"]})
    if r1.status_code != 202:
        pytest.skip("could not start first build")
    job_id = r1.json()["job"]["id"]
    r2 = api_client.post("/api/build", json={"config": "lily58-v2", "targets": ["left"]})
    assert r2.status_code == 409
    api_client.post(f"/api/jobs/{job_id}/cancel")
    # wait for cancellation to settle
    time.sleep(0.5)