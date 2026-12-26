"""Engine-side plan rules: must match web/lib/plan-config.ts."""

from types import SimpleNamespace

from app.repositories.entitlements import resolve


def flow(trigger, *node_types):
    return SimpleNamespace(
        trigger=trigger,
        definition={"nodes": [{"type": "trigger"}] + [{"type": t} for t in node_types]},
    )


def test_tier_defaults_when_no_plan_row():
    basic = resolve("basic", None)
    assert basic.features["automation"] is False
    assert basic.features["broadcast"] is True
    assert basic.broadcast_per_month == 2000
    assert resolve("enterprise", None).broadcast_per_month is None


def test_plan_row_overrides_defaults_and_null_means_unlimited():
    row = {
        "limits": {"broadcastPerMonth": None},
        "feature_flags": {"automation": True, "broadcast": False},
        "flow_nodes": ["send_text"],
    }
    ent = resolve("basic", row)
    assert ent.features["automation"] is True
    assert ent.features["broadcast"] is False
    assert ent.features["catalog"] is False  # missing flag → tier default
    assert ent.broadcast_per_month is None
    assert ent.flow_nodes == ("send_text",)


def test_missing_or_bad_limit_falls_back_to_tier():
    assert resolve("pro", {"limits": {}}).broadcast_per_month == 10_000
    assert resolve("pro", {"limits": {"broadcastPerMonth": -5}}).broadcast_per_month == 10_000


def test_automation_flow_blocked_without_feature():
    ent = resolve("basic", None)  # automation off, broadcast on
    assert not ent.flow_allowed(flow("keyword", "send_text"))
    assert ent.flow_allowed(flow("broadcast", "broadcast_message"))


def test_flow_with_step_outside_plan_is_blocked():
    ent = resolve("pro", {"flow_nodes": ["send_text"]})
    assert ent.flow_allowed(flow("keyword", "send_text"))
    assert not ent.flow_allowed(flow("keyword", "send_text", "ai_agent"))
    # broadcast_message is governed by the broadcast feature, not the step list
    assert ent.flow_allowed(flow("broadcast", "broadcast_message", "send_text"))


def test_catalog_step_needs_the_catalog_feature():
    for nodes in (None, ["send_text", "send_catalog"]):
        ent = resolve("pro", {"feature_flags": {"catalog": False}, "flow_nodes": nodes})
        assert not ent.flow_allowed(flow("keyword", "send_catalog"))
        assert ent.flow_allowed(flow("keyword", "send_text"))
    assert resolve("pro", None).flow_allowed(flow("keyword", "send_catalog"))


def test_posts_need_facebook_or_instagram():
    off = {"wa_official": None, "facebook": 0, "instagram": 0}
    assert resolve("basic", None).features["posts"] is True
    assert resolve("basic", {"limits": {"channels": off}}).features["posts"] is False
    assert resolve("basic", {"limits": {"channels": off | {"instagram": 1}}}).features["posts"] is True
    assert resolve("pro", {"feature_flags": {"posts": False}}).features["posts"] is False
