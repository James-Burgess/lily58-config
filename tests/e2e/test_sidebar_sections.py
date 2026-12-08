"""Sidebar navigation: clicking a section hides the others."""

from __future__ import annotations

import pytest


def test_sidebar_does_not_hide_other_sections(page):
    p, base = page
    p.goto(f"{base}/lily/?config=lily58-v1", wait_until="networkidle")
    p.wait_for_timeout(500)
    # click Settings
    p.locator(".nav-item", has_text="Settings").click()
    p.wait_for_timeout(300)
    # the keymap view should still be visible (not hidden)
    hidden = p.locator("#view-keymap").get_attribute("hidden")
    assert hidden is None, "keymap section should remain visible when switching views"