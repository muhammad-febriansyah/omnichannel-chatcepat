"""The ready-made ChatCepat flows must be wired correctly and not fight each other."""

from __future__ import annotations

import re
from types import SimpleNamespace

from app.setup_chatcepat import FAQS, FLOWS, price_answer


def _targets(node: dict) -> list[str]:
    refs = [node.get("next"), node.get("else"), node.get("handoff_next"), *(b["next"] for b in node.get("branches", []))]
    return [r for r in refs if r]


def test_every_step_is_wired_and_reachable():
    for name, nodes in FLOWS:
        by_id = {n["id"]: n for n in nodes}
        assert len(by_id) == len(nodes), name
        seen, queue = set(), ["start"]
        while queue:
            step = queue.pop()
            if step not in seen:
                seen.add(step)
                queue += _targets(by_id[step])
        assert seen == set(by_id), name


def test_flows_only_use_variables_they_have():
    for name, nodes in FLOWS:
        known = {"nama", "pesan"} | {n["save_as"] for n in nodes if n.get("save_as")}
        used = set(re.findall(r"\{\{\s*(\w+)", str(nodes)))
        assert used <= known, name


def test_active_together_without_overlap():
    words = [w for _, nodes in FLOWS if nodes[0]["trigger"]["kind"] == "keyword" for w in nodes[0]["trigger"]["match"]]
    assert len(words) == len(set(words))
    kinds = [nodes[0]["trigger"]["kind"] for _, nodes in FLOWS]
    assert kinds.count("welcome") == kinds.count("fallback") == 1


def test_broadcasts_name_an_audience_and_offer_stop():
    casts = [nodes for _, nodes in FLOWS if nodes[0]["trigger"]["kind"] == "broadcast"]
    assert len(casts) == 3
    for nodes in casts:
        assert nodes[0]["trigger"]["tags"] and nodes[1]["type"] == "broadcast_message" and "*STOP*" in nodes[1]["text"]


def test_answers_fit_in_the_prompt_and_price_is_readable():
    assert len(FAQS) < 15  # with the price answer: still sent to the AI as a whole
    basic = SimpleNamespace(tier="basic", name="Basic", price_idr=249000, period="month", limits={}, feature_flags={"automation": False})
    text = price_answer([basic])
    assert text.startswith("Basic: Rp249.000/bulan.")
    assert "TIDAK termasuk balasan otomatis dan AI" in text and "2.000 pesan per bulan" in text
