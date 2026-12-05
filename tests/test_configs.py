from pathlib import Path

from keys import configs


def test_discovers_variants():
    slugs = [c.slug for c in configs.discover()]
    assert "lily58-v1" in slugs
    assert "lily58-v2" in slugs
    assert "corne-v1" in slugs


def test_every_config_has_a_keymap_under_config():
    for cfg in configs.discover():
        assert cfg.files["keymap"].startswith("config/")


def test_lily58_variants_expose_conf_and_layout():
    for cfg in configs.discover():
        if cfg.board.id == "lily58":
            assert "conf" in cfg.files
            assert "layout" in cfg.files


def test_corne_only_exposes_keymap():
    cfg = configs.require("corne-v1")
    assert list(cfg.files) == ["keymap"]


def test_defaults_resolve_to_first_variant():
    defaults = configs.defaults()
    assert defaults["lily58"] == "lily58-v1"
    assert defaults["corne"] == "corne-v1"


def test_write_refuses_wrong_kind_of_file(tmp_path, monkeypatch):
    # Point the whole repo at a throwaway copy so no real config is touched.
    import shutil
    from keys import repo

    root = tmp_path / "repo"
    (root / "editor").mkdir(parents=True)
    shutil.copytree(repo.CONFIG_ROOT, root / "config")
    monkeypatch.setattr(repo, "ROOT", root)
    monkeypatch.setattr(repo, "CONFIG_ROOT", root / "config")

    cfg = configs.require("corne-v1")
    original = configs.read(cfg, "keymap")
    try:
        configs.write(cfg, "keymap", "not a keymap")
    except configs.ConfigError as err:
        assert "content looks wrong" in str(err)
    else:
        raise AssertionError("guard should have refused the write")
    assert configs.read(cfg, "keymap") == original
