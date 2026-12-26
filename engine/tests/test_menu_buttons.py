"""Menu options: real buttons on WA Official and Telegram, text on other channels."""

import asyncio
import json
import uuid
from types import SimpleNamespace

import pytest

from app.pipeline.reply import Reply
from app.services import inbound


@pytest.mark.parametrize(
    ("channel_type", "real_buttons"),
    [("wa_official", True), ("telegram", True), ("wa_unofficial", False), ("facebook", False)],
)
def test_menu_buttons_per_channel(monkeypatch, channel_type, real_buttons):
    sent = []

    async def publish(raw):
        sent.append(json.loads(raw))

    monkeypatch.setattr(inbound, "publish_outbound", publish)
    channel = SimpleNamespace(id=uuid.uuid4(), type=channel_type)
    contact = SimpleNamespace(external_id="55", phone=None)
    conv = SimpleNamespace(id=uuid.uuid4())
    reply = Reply(text="Pilih:", buttons=[("1", "Harga"), ("2", "Lokasi")])

    asyncio.run(inbound._publish_outbound(channel, contact, conv, reply, "idem"))

    cmd = sent[0]
    if real_buttons:
        assert cmd["type"] == "interactive"
        assert [b["title"] for b in cmd["buttons"]] == ["Harga", "Lokasi"]
        assert cmd["body"] == "Pilih:"
    else:
        assert cmd["type"] == "text"
        assert "1. Harga" in cmd["body"]
