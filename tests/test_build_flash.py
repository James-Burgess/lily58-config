from keys import build, configs, flash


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
