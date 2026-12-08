"""Key-test panel in the Firmware view."""

from __future__ import annotations

import pytest


def test_key_tester_shows_keypresses(page):
    p, base = page
    p.goto(f"{base}/lily/?config=lily58-v1&view=firmware", wait_until="networkidle")
    p.wait_for_timeout(800)
    # Simulate the post-flash state: unhide the test section and seed check items.
    p.evaluate("""() => {
      const sec = document.querySelector('[data-el="test"]');
      if (sec) sec.hidden = false;
      const checks = document.querySelector('[data-el="checks"]');
      if (checks && !checks.children.length) {
        for (const id of ['letters','left','right']) {
          const li = document.createElement('li');
          li.dataset.check = id;
          li.textContent = id;
          checks.appendChild(li);
        }
      }
      document.querySelector('[data-el="test-input"]')?.focus();
    }""")
    p.wait_for_timeout(200)
    p.keyboard.type("a")
    p.wait_for_timeout(200)
    value = p.locator('[data-el="test-input"]').input_value()
    assert value != "", "typed keypress should appear in the tester input"