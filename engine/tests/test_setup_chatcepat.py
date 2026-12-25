"""The ready-made ChatCepat flows must be wired correctly and not fight each other."""

from __future__ import annotations

import re
from types import SimpleNamespace

from app.pipeline.flow_engine import _branch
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


def test_one_chat_flow_covers_every_topic():
    """An account runs one flow, so a single flow has to route all topics."""
    chat = [nodes for _, nodes in FLOWS if nodes[0]["trigger"]["kind"] not in ("comment", "broadcast")]
    assert len(chat) == 1 and chat[0][0]["trigger"]["kind"] == "fallback"
    by_id = {n["id"]: n for n in chat[0]}

    def route(message: str) -> str:
        step = by_id[by_id["start"]["next"]]
        while step["type"] == "condition":
            step = by_id[_branch(step, {"pesan": message})]
        return step["id"]

    assert route("Halo Kak") == "sapa"
    assert route("halo, harganya berapa ya") == "tandai_harga"
    assert route("mau lihat DEMO dong") == "tanya_nama"
    assert route("kok gak bisa login ya") == "maaf"
    assert route("saya sudah transfer kak") == "tanya_email"
    assert route("bisa dipakai di iPhone?") == "ai_cs"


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
