"""Landing page end-to-end tests."""

from __future__ import annotations


def test_landing_loads(page):
    p, base = page
    p.goto(base + "/", wait_until="networkidle")
    assert p.title() == "Keys"
    assert p.locator("#list").count() == 1


def test_landing_lists_configs(page):
    p, base = page
    p.goto(base + "/", wait_until="networkidle")
    # at least the three known configs
    assert p.locator(".config").count() >= 3
    assert p.locator("a.edit").count() >= 3
    assert p.locator("a.flash").count() >= 3


def test_landing_shows_build_badges(page):
    p, base = page
    p.goto(base + "/", wait_until="networkidle")
    states = p.locator(".state").all_text_contents()
    # lily58 v1 and v2 are built; corne v1 is stale
    assert any("Built" in s for s in states)
    assert any("Out of date" in s for s in states)


def test_landing_logo_and_favicon(page):
    p, base = page
    r = p.request.get(base + "/logo.webp")
    assert r.status == 200
    r = p.request.get(base + "/favicon.png")
    assert r.status == 200


def test_landing_flash_links_point_to_firmware_view(page):
    p, base = page
    p.goto(base + "/", wait_until="networkidle")
    hrefs = p.locator("a.flash").evaluate_all("els => els.map(e => e.getAttribute('href'))")
    assert all("view=firmware" in h for h in hrefs)