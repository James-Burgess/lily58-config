from keys import configs, firmware


def test_manifest_round_trip(tmp_path):
    cfg = configs.require("corne-v1")
    manifest = firmware.write_manifest(cfg, root=tmp_path)
    assert manifest["config"] == "corne-v1"
    assert manifest["digest"] == firmware.config_digest(cfg)
    assert firmware.read_manifest(cfg, root=tmp_path)["digest"] == manifest["digest"]


def test_status_is_stale_when_digest_differs(tmp_path):
    cfg = configs.require("lily58-v2")
    firmware.write_manifest(cfg, root=tmp_path)
    state = firmware.status(cfg, root=tmp_path)
    assert state["built"] is True
    assert state["stale"] is False

    # a manifest that was built from a different config digest
    bad = firmware.manifest_path(cfg, root=tmp_path)
    bad.write_text('{"digest":"old","built_at":"2000-01-01T00:00:00+00:00"}')
    state = firmware.status(cfg, root=tmp_path)
    assert state["built"] is True
    assert state["stale"] is True
    assert state["ready"] is False


def test_artifact_names():
    lily = configs.require("lily58-v2")
    corne = configs.require("corne-v1")
    assert firmware.artifact_name(lily, "left") == "lily58_left.uf2"
    assert firmware.artifact_name(lily, "settings_reset") == "settings_reset.uf2"
    assert firmware.artifact_name(corne, "left") == "crkbd_rev1_v1.hex"
    assert firmware.artifact_name(corne, "right") == "crkbd_rev1_v1.hex"
