"""The customer sees "typing…" from the moment the AI starts, never after the reply."""

import asyncio
import json
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.ai import typing_signal

CHANNEL = SimpleNamespace(id=uuid4(), type="telegram")
CONTACT = SimpleNamespace(external_id="77", phone=None)
INBOUND = SimpleNamespace(provider_message_id="m1", comment=None)


@pytest.fixture
def sent(monkeypatch):
    out = []

    async def publish(payload):
        out.append(json.loads(payload))

    monkeypatch.setattr(typing_signal, "publish_typing", publish)
    return out


async def test_typing_starts_at_once_repeats_and_stops(sent, monkeypatch):
    monkeypatch.setitem(typing_signal.REFRESH_SECONDS, "telegram", 0.02)
    async with typing_signal.show_typing(CHANNEL, CONTACT, INBOUND):
        await asyncio.sleep(0.07)
    count = len(sent)
    assert count >= 2
    assert (sent[0]["channel_id"], sent[0]["to"]["external_id"], sent[0]["message_id"]) == (str(CHANNEL.id), "77", "m1")
    await asyncio.sleep(0.05)
    assert len(sent) == count


async def test_public_comment_shows_no_typing(sent):
    async with typing_signal.show_typing(CHANNEL, CONTACT, SimpleNamespace(provider_message_id="m1", comment=object())):
        await asyncio.sleep(0)
    assert sent == []


async def test_failures_never_reach_the_reply_and_errors_still_stop_it(monkeypatch):
    async def broken(_):
        raise ConnectionError("redis down")

    monkeypatch.setattr(typing_signal, "publish_typing", broken)
    async with typing_signal.show_typing(CHANNEL, CONTACT, INBOUND):
        await asyncio.sleep(0)
    before = len(asyncio.all_tasks())
    with pytest.raises(ValueError):
        async with typing_signal.show_typing(CHANNEL, CONTACT, INBOUND):
            raise ValueError("llm")
    assert len(asyncio.all_tasks()) == before


async def test_whatsapp_official_types_before_every_bot_reply(sent, monkeypatch):
    from app.services import inbound as svc

    waits = []

    async def fake_sleep(seconds):
        waits.append(seconds)
        await real_sleep(0)

    real_sleep = asyncio.sleep
    monkeypatch.setattr(svc.asyncio, "sleep", fake_sleep)
    official = SimpleNamespace(id=uuid4(), type="wa_official")

    await svc._type_first(official, CONTACT, INBOUND, "x" * 40, 0)
    assert waits == [2.5] and sent[0]["message_id"] == "m1"
    await svc._type_first(official, CONTACT, INBOUND, "x" * 1000, 0)
    assert waits[-1] == 5  # long texts never hold the reply longer
    await svc._type_first(official, CONTACT, INBOUND, "x" * 40, 6)  # the AI took longer than that
    await svc._type_first(CHANNEL, CONTACT, INBOUND, "x" * 40, 0)  # the gateway types for the others
    assert len(waits) == 2
