import importlib.util
from pathlib import Path

from keys import build, configs, flash, repo


def _zmk_build_script():
    path = Path(__file__).resolve().parents[1] / "docker" / "zmk-build.py"
    spec = importlib.util.spec_from_file_location("zmk_build", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_build_plan_rejects_unknown_target():
    cfg = configs.require("lily58-v2")
    try:
        build.plan(cfg, ["left", "nope"])
    except ValueError as err:
        assert "nope" in str(err)
    else:
        raise AssertionError("unknown target should be rejected")


def test_flash_plan_defaults_to_non_optional():
    cfg = configs.require("lily58-v2")
    assert [t.id for t in flash.plan(cfg, None)] == ["left", "right"]


def test_flash_plan_accepts_explicit_targets():
    cfg = configs.require("corne-v1")
    assert [t.id for t in flash.plan(cfg, ["right"])] == ["right"]


def test_zmk_build_cache_is_per_variant(monkeypatch, tmp_path):
    """A shared tree pins the first ZMK_CONFIG, so variants must never share one."""
    monkeypatch.setattr(repo, "ZMK_BUILD_ROOT", tmp_path)
    v1 = configs.require("lily58-v1")
    v2 = configs.require("lily58-v2")
    assert build.zmk_build_cache(v1) == tmp_path / "lily58" / "v1"
    assert build.zmk_build_cache(v2) == tmp_path / "lily58" / "v2"


def test_zmk_image_tag_tracks_the_build_recipe(monkeypatch, tmp_path):
    """Changing the west manifest or the container script must create a new image."""
    root = tmp_path / "repo"
    docker = root / "docker"
    west = root / "config" / "lily58" / "west.yml"
    docker.mkdir(parents=True)
    west.parent.mkdir(parents=True)
    west.write_text("manifest:\n")
    (docker / "Dockerfile").write_text("FROM scratch\n")
    script = docker / "zmk-build.py"
    script.write_text("# build\n")
    cfg = configs.require("lily58-v1")
    monkeypatch.setattr(repo, "ROOT", root)
    monkeypatch.setattr(repo, "DOCKER_ROOT", docker)

    first = build.zmk_image(cfg)
    script.write_text("# changed\n")
    second = build.zmk_image(cfg)

    assert first.startswith("keys-zmk-lily58:")
    assert first != second


def test_zmk_build_pristines_when_cached_config_differs(tmp_path):
    zmk = _zmk_build_script()
    build_dir = tmp_path / "lily58_left"
    build_dir.mkdir()
    (build_dir / "CMakeCache.txt").write_text(
        "CACHED_ZMK_CONFIG:STRING=/keymaps/lily58/v2\n"
    )

    assert zmk.pristine_mode(str(build_dir), "/keymaps/lily58/v1") == "always"
    assert zmk.pristine_mode(str(build_dir), "/keymaps/lily58/v2") == "auto"


def test_zmk_build_pristines_when_cached_snippets_differ(tmp_path):
    zmk = _zmk_build_script()
    build_dir = tmp_path / "lily58_left"
    build_dir.mkdir()
    (build_dir / "CMakeCache.txt").write_text(
        "CACHED_ZMK_CONFIG:STRING=/keymaps/lily58/v1\n"
        "CACHED_SNIPPET:STRING=\n"
    )

    studio = ["studio-rpc-usb-uart"]
    assert zmk.pristine_mode(str(build_dir), "/keymaps/lily58/v1", studio) == "always"
    assert zmk.pristine_mode(str(build_dir), "/keymaps/lily58/v1", []) == "auto"


def test_zmk_build_pristines_when_there_is_no_cache(tmp_path):
    zmk = _zmk_build_script()
    assert zmk.pristine_mode(str(tmp_path / "fresh"), "/keymaps/lily58/v1") == "auto"
