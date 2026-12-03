"""Agent comment replies: which inbound messages count as a FB/IG comment."""

from types import SimpleNamespace

import pytest

from app.services.conversation import CommentReplyError, comment_ref, send_comment_reply


def _msg(**kw):
    base = {"direction": "inbound", "media": None, "body": "halo", "provider_message_id": "mid.1"}
    base.update(kw)
    return SimpleNamespace(**base)


def test_comment_ref_from_media():
    m = _msg(media={"comment": {"comment_id": "c1", "post_id": "p1", "parent_id": None}})
    assert comment_ref(m) == {"comment_id": "c1", "post_id": "p1"}


def test_comment_ref_legacy_body_label():
    m = _msg(body="💬 Komentar: berapa harganya?", provider_message_id="c9")
    assert comment_ref(m) == {"comment_id": "c9", "post_id": None}


def test_plain_dm_is_not_a_comment():
    assert comment_ref(_msg()) is None


def test_outbound_is_never_a_comment():
    m = _msg(direction="outbound", media={"comment": {"comment_id": "c1"}})
    assert comment_ref(m) is None


@pytest.mark.asyncio
async def test_rejects_bad_mode_and_empty_body():
    import uuid

    with pytest.raises(CommentReplyError):
        await send_comment_reply(uuid.uuid4(), "hai", "broadcast")
    with pytest.raises(CommentReplyError):
        await send_comment_reply(uuid.uuid4(), "   ", "public")


# Bot replies to a comment are tagged like an agent's, so the inbox knows the DM is used.
from app.pipeline.reply import Reply  # noqa: E402
from app.services.inbound import bot_reply_media  # noqa: E402


def _inbound(comment=True):
    c = SimpleNamespace(comment_id="c1", post_id="p1") if comment else None
    return SimpleNamespace(comment=c)


def test_bot_private_reply_is_tagged():
    media = bot_reply_media(Reply(text="cek DM", mode="private_reply"), _inbound(), "m1")
    assert media == {"comment_reply": {"comment_id": "c1", "post_id": "p1", "mode": "private", "source_message_id": "m1"}}


def test_bot_public_reply_is_tagged():
    media = bot_reply_media(Reply(text="halo", mode="comment_reply"), _inbound(), "m1")
    assert media["comment_reply"]["mode"] == "public"


def test_bot_normal_reply_has_no_tag():
    assert bot_reply_media(Reply(text="halo"), _inbound(comment=False), "m1") is None
    assert bot_reply_media(Reply(media_url="/u/a.jpg"), _inbound(), "m1") == {"url": "/u/a.jpg"}
