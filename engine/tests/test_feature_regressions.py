"""Service regressions against isolated PostgreSQL, with outbound delivery mocked."""

import asyncio
import os
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock

import pytest
import pytest_asyncio
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.models import Base, Broadcast, BroadcastRecipient, Channel, Contact, Conversation, Flow, Message, Tenant, User
from app.contracts.events import InboundMessage, MessageStatus
from app.repositories import broadcasts as broadcasts_repo
from app.services import broadcast, conversation, inbound, status


@pytest_asyncio.fixture
async def service_db(monkeypatch):
    dsn = os.getenv("SOCIAL_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("requires isolated SOCIAL_TEST_DATABASE_URL")
    dsn = dsn.replace("postgres://", "postgresql+asyncpg://", 1).split("?")[0]
    admin = create_async_engine(dsn)
    schema = "feature_test_" + uuid.uuid4().hex
    async with admin.begin() as connection:
        await connection.execute(sa.text(f"CREATE SCHEMA {schema}"))
    engine = create_async_engine(dsn, connect_args={"server_settings": {"search_path": schema}})
    names = {"plans", "tenants", "users", "ai_agents", "tags", "channels", "contacts", "conversations", "messages", "flows", "conversation_states", "broadcasts", "broadcast_recipients"}
    tables = [table for table in Base.metadata.tables.values() if table.name in names]
    async with engine.begin() as connection:
        def create_schema(sync):
            for table in tables:
                for column in table.columns:
                    if isinstance(column.type, sa.Enum):
                        column.type.create(sync, checkfirst=True)
            Base.metadata.create_all(sync, tables=tables)
        await connection.run_sync(create_schema)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    sent = AsyncMock(return_value="1-0")
    for module in (broadcast, conversation, inbound, status):
        monkeypatch.setattr(module, "AsyncSessionLocal", factory)
        if hasattr(module, "publish_outbound"):
            monkeypatch.setattr(module, "publish_outbound", sent)
        if hasattr(module, "publish_realtime"):
            monkeypatch.setattr(module, "publish_realtime", AsyncMock())
    monkeypatch.setattr(broadcast, "engine", engine)
    try:
        yield factory, sent
    finally:
        await engine.dispose()
        async with admin.begin() as connection:
            await connection.execute(sa.text(f"DROP SCHEMA {schema} CASCADE"))
        await admin.dispose()


async def seed(factory, channel_type="wa_unofficial"):
    async with factory() as session, session.begin():
        tenant = Tenant(name="Audit", slug=uuid.uuid4().hex)
        session.add(tenant)
        await session.flush()
        channel = Channel(tenant_id=tenant.id, type=channel_type, name="Audit channel", status="connected", auto_reply_enabled=True, auto_reply_mode="menu")
        session.add(channel)
        await session.flush()
        return tenant.id, channel.id


def incoming(channel_id, body="halo", message_id=None, channel_type="wa_unofficial"):
    mid = message_id or uuid.uuid4().hex
    return InboundMessage.model_validate({
        "event_id": uuid.uuid4().hex, "dedup_key": f"{channel_id}:{mid}",
        "channel_id": str(channel_id), "channel_type": channel_type,
        "from": {"external_id": "628123456789", "phone": "628123456789", "name": "Budi"},
        "type": "text", "body": body, "provider_message_id": mid,
        "timestamp": datetime.now(timezone.utc),
    })


async def test_unofficial_autoreply_transaction_and_replay(service_db):
    factory, sent = service_db
    _, cid = await seed(factory)
    event = incoming(cid)
    await inbound.handle(event)
    await inbound.handle(event)
    async with factory() as session:
        assert await session.scalar(sa.select(sa.func.count()).select_from(Message)) == 2
    assert sent.await_count == 1


async def test_inbound_with_wrong_channel_type_is_dropped(service_db):
    # A Telegram-shaped event aimed at a WhatsApp channel is forged: no message, no reply.
    factory, sent = service_db
    _, cid = await seed(factory)
    await inbound.handle(incoming(cid, channel_type="telegram"))
    async with factory() as session:
        assert await session.scalar(sa.select(sa.func.count()).select_from(Message)) == 0
    assert sent.await_count == 0


async def test_message_after_resolve_reopens_the_same_conversation(service_db):
    # A second conversation would list the same customer twice in the inbox.
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        session.add(Flow(tenant_id=tid, name="Sapa", trigger="welcome", status="active", definition={"nodes": [
            {"id": "start", "type": "trigger", "trigger": {"kind": "welcome"}, "next": "hi"},
            {"id": "hi", "type": "send_text", "text": "Selamat datang", "next": None},
        ]}))
    await inbound.handle(incoming(cid))
    async with factory() as session, session.begin():
        await session.execute(sa.update(Conversation).values(status="resolved", handler="agent"))
    await inbound.handle(incoming(cid, "halo lagi"))
    await inbound.handle(incoming(cid, "masih di sini"))
    async with factory() as session:
        conv = (await session.scalars(sa.select(Conversation))).one()
        assert (conv.status, conv.handler, conv.unread_count) == ("open", "bot", 3)
        with pytest.raises(ValueError):  # another tenant cannot clear it
            await conversation.mark_read(conv.id, uuid.uuid4())
        await conversation.mark_read(conv.id, tid)
        await session.refresh(conv)
        assert conv.unread_count == 0
        bodies = (await session.scalars(sa.select(Message.body).where(Message.sender == "bot"))).all()
    assert bodies.count("Selamat datang") == 2  # greeted at the start and after reopening only


async def test_reopened_conversation_gets_the_fallback_text_again(service_db):
    factory, _ = service_db
    _, cid = await seed(factory)
    await inbound.handle(incoming(cid))
    async with factory() as session, session.begin():
        await session.execute(sa.update(Conversation).values(status="resolved"))
    await inbound.handle(incoming(cid, "halo lagi"))
    await inbound.handle(incoming(cid, "masih di sini"))
    async with factory() as session:
        bodies = (await session.scalars(sa.select(Message.body).where(Message.sender == "bot"))).all()
    assert len(bodies) == 2  # once at the start, once after reopening, not on every message


async def test_broadcast_rechecks_optout_and_serializes_dispatch(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        contacts = [Contact(tenant_id=tid, phone=f"62812345678{i}", opt_in_status="opted_in") for i in range(3)]
        session.add_all(contacts)
        campaign = Broadcast(tenant_id=tid, channel_id=cid, name="Audit", body_snapshot="Info")
        session.add(campaign)
        await session.flush()
        bid, optout_id = campaign.id, contacts[0].id
    await broadcast.run_broadcast(bid, tid)
    async with factory() as session, session.begin():
        await session.execute(sa.update(Contact).where(Contact.id == optout_id).values(opt_in_status="opted_out"))
    async def publish(_payload):
        await asyncio.sleep(0.05)
        return "1-0"
    sent.side_effect = publish
    await asyncio.gather(broadcast.dispatch(bid, throttle_s=0), broadcast.dispatch(bid, throttle_s=0))
    assert sent.await_count == 2
    async with factory() as session:
        result = await session.get(Broadcast, bid)
        assert result.status == "done"
        assert result.stats["sent"] == 2
        assert result.stats["skipped_optout"] == 1


async def test_broadcast_to_chosen_contacts_reports_real_delivery(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        people = [
            Contact(tenant_id=tid, name="Ani", phone="628111111111", opt_in_status="opted_in"),
            Contact(tenant_id=tid, name="Budi", phone="628111111112", opt_in_status="opted_in"),
            Contact(tenant_id=tid, name="Cici", phone="628111111113", opt_in_status="unknown"),
            Contact(tenant_id=tid, name="Tidak dipilih", phone="628111111114", opt_in_status="opted_in"),
            Contact(tenant_id=tid, name="Dari Instagram", external_id="ig-1", opt_in_status="opted_in", tags=["promo"]),
        ]
        session.add_all(people)
        await session.flush()
        chosen = [str(c.id) for c in people[:3]]
        campaign = Broadcast(tenant_id=tid, channel_id=cid, name="Pilihan", body_snapshot="Halo {{nama}}", audience_filter={"contact_ids": chosen})
        nobody = Broadcast(tenant_id=tid, channel_id=cid, name="Kosong", body_snapshot="Halo", audience_filter={"contact_ids": []})
        no_number = Broadcast(tenant_id=tid, channel_id=cid, name="Instagram", body_snapshot="Halo", audience_filter={"tags": ["promo"]})
        session.add_all([campaign, nobody, no_number])
        await session.flush()
        bid, empty_id, no_number_id, ani, budi = campaign.id, nobody.id, no_number.id, people[0].id, people[1].id
    assert (await broadcast.run_broadcast(empty_id, tid))["pending"] == 0
    assert (await broadcast.run_broadcast(no_number_id, tid))["pending"] == 0  # WhatsApp cannot reach it
    assert (await broadcast.run_broadcast(bid, tid))["pending"] == 2  # not Cici (no consent), not the fourth
    await broadcast.dispatch(bid, throttle_s=0)
    assert "Halo Ani" in "".join(c.args[0] for c in sent.await_args_list)

    async def report(contact_id, state, error=None):
        await status.apply_status_event(MessageStatus.model_validate({
            "idempotency_key": f"bcast:{bid}:{contact_id}", "status": state, "error": error,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }))
    await report(ani, "delivered")
    await report(budi, "failed", "Nomor tidak terdaftar di WhatsApp")
    await report(budi, "sent")  # late event: the failure and its reason stay
    async with factory() as session:
        query = sa.select(BroadcastRecipient).where(BroadcastRecipient.broadcast_id == bid)
        rows = {r.contact_id: r for r in await session.scalars(query)}
        assert rows[ani].status == "delivered"
        assert (rows[budi].status, rows[budi].error) == ("failed", "Nomor tidak terdaftar di WhatsApp")


async def test_compose_rejects_non_whatsapp_phone_and_empty_text(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory, "telegram")
    with pytest.raises(ValueError, match="hanya untuk WhatsApp"):
        await conversation.start_conversation(tid, cid, "08123456789", body="halo")
    with pytest.raises(ValueError, match="pesan kosong"):
        await conversation.start_conversation(tid, cid, "08123456789", body=" ")
    assert sent.await_count == 0


async def test_assign_rejects_other_tenant_agent(service_db):
    factory, _ = service_db
    tid, cid = await seed(factory)
    other_tid, _ = await seed(factory)
    async with factory() as session, session.begin():
        contact = Contact(tenant_id=tid, phone="62812345678")
        agent = User(tenant_id=other_tid, name="Other", email="other@example.test", password_hash="unused", role="client", status="active")
        session.add_all([contact, agent])
        await session.flush()
        conv = Conversation(tenant_id=tid, channel_id=cid, contact_id=contact.id)
        session.add(conv)
        await session.flush()
        conv_id, agent_id = conv.id, agent.id
    with pytest.raises(ValueError, match="tenant ini"):
        await conversation.assign_conversation(conv_id, agent_id, tid)


async def test_disabled_flow_does_not_resume_and_fallback_triggers(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        flow = Flow(tenant_id=tid, name="Fallback", trigger="fallback", status="active", definition={"nodes": [
            {"id": "start", "type": "trigger", "trigger": {"kind": "fallback"}, "next": "text"},
            {"id": "text", "type": "send_text", "text": "Fallback aktif", "next": "wait"},
            {"id": "wait", "type": "wait_reply", "next": "old"},
            {"id": "old", "type": "send_text", "text": "BUG disabled flow"},
        ]})
        session.add(flow)
        await session.flush()
        fid = flow.id
    await inbound.handle(incoming(cid))
    assert "Fallback aktif" in sent.call_args.args[0]
    async with factory() as session, session.begin():
        await session.execute(sa.update(Flow).where(Flow.id == fid).values(status="draft"))
    await inbound.handle(incoming(cid, "jawaban"))
    assert "BUG disabled flow" not in sent.call_args.args[0]


@pytest.mark.parametrize("raw,expected", [("0812-3456-789", "628123456789"), ("+81 9012345678", "819012345678"), ("0081 9012345678", "819012345678")])
def test_international_phone_not_rewritten_as_indonesian(raw, expected):
    assert conversation._normalize_phone(raw) == expected


def test_inbound_media_preview_label():
    from datetime import datetime, timezone

    from app.contracts.events import InboundMessage
    from app.services.inbound import _inbound_kind, _preview

    def msg(media, typ="file"):
        return InboundMessage.model_validate({
            "channel_id": "00000000-0000-0000-0000-000000000001", "channel_type": "wa_unofficial", "event_id": "e",
            "dedup_key": "d", "provider_message_id": "p",
            "from": {"external_id": "62812"}, "type": typ,
            "media": media, "timestamp": datetime.now(timezone.utc).isoformat(),
        })

    assert _preview(None, _inbound_kind(msg({"url": "/uploads/a.ogg", "mime": "audio/ogg"}))) == "[audio]"
    assert _preview(None, _inbound_kind(msg({"url": "/uploads/a.jpg", "mime": "image/jpeg"}, "image"))) == "[foto]"
    assert _preview(None, _inbound_kind(msg({"url": "/uploads/a.pdf", "mime": "application/pdf"}))) == "[dokumen]"
    assert _preview("halo", _inbound_kind(msg(None, "text"))) == "halo"


def test_flow_message_variants_pick_one():
    from app.pipeline.flow_engine import pick_text

    node = {"text": "Halo kak!", "variants": ["Hai kak 👋", "", "Halo, ada yang bisa dibantu?"]}
    seen = {pick_text(node) for _ in range(200)}
    assert seen == {"Halo kak!", "Hai kak 👋", "Halo, ada yang bisa dibantu?"}
    assert pick_text({"text": "Satu"}) == "Satu"
    assert pick_text({"text": "", "variants": []}) == ""


async def suspend(factory, tid):
    async with factory() as session, session.begin():
        await session.execute(sa.update(Tenant).where(Tenant.id == tid).values(status="suspended"))


async def test_suspended_tenant_keeps_messages_but_sends_nothing(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        session.add(Contact(tenant_id=tid, phone="62811111111", opt_in_status="opted_in"))
        running = Broadcast(tenant_id=tid, channel_id=cid, name="A", body_snapshot="Info")
        draft = Broadcast(tenant_id=tid, channel_id=cid, name="B", body_snapshot="Info")
        session.add_all([running, draft])
        await session.flush()
        running_id, draft_id = running.id, draft.id
    await broadcast.run_broadcast(running_id, tid)
    await suspend(factory, tid)

    await inbound.handle(incoming(cid))
    result = await broadcast.dispatch(running_id, throttle_s=0)
    with pytest.raises(ValueError, match="ditangguhkan"):
        await broadcast.run_broadcast(draft_id, tid)

    assert result["paused"] is True
    assert sent.await_count == 0
    async with factory() as session:
        assert await session.scalar(sa.select(sa.func.count()).select_from(Message)) == 1
        assert await broadcasts_repo.running_broadcasts(session) == []


async def test_compose_refuses_opted_out_contact(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        session.add(Contact(tenant_id=tid, phone="628123456789", opt_in_status="opted_out"))
    with pytest.raises(ValueError, match="opt-out"):
        await conversation.start_conversation(tid, cid, "08123456789", body="halo")
    assert sent.await_count == 0


async def test_flow_loop_without_wait_sends_each_step_once(service_db):
    factory, sent = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        session.add(Flow(tenant_id=tid, name="Loop", trigger="fallback", status="active", definition={"nodes": [
            {"id": "start", "type": "trigger", "trigger": {"kind": "fallback"}, "next": "a"},
            {"id": "a", "type": "send_text", "text": "A", "next": "b"},
            {"id": "b", "type": "send_text", "text": "B", "next": "a"},
        ]}))
    await inbound.handle(incoming(cid))
    assert sent.await_count == 2


async def test_stop_from_official_number_reaches_the_saved_contact(service_db):
    factory, _ = service_db
    tid, cid = await seed(factory, "wa_official")
    async with factory() as session, session.begin():
        session.add(Contact(tenant_id=tid, phone="628123456789", opt_in_status="opted_in"))  # typed in the app
    stop = incoming(cid, "STOP", channel_type="wa_official")
    stop.from_.phone = stop.from_.external_id = "+628123456789"  # how WhatsApp Official sends it
    await inbound.handle(stop)
    async with factory() as session:
        contact = (await session.scalars(sa.select(Contact))).one()
        assert contact.opt_in_status == "opted_out"


async def test_same_contact_created_twice_at_once(service_db):
    factory, _ = service_db
    tid, cid = await seed(factory)
    async with factory() as session, session.begin():
        await session.execute(sa.text("CREATE UNIQUE INDEX uq_c ON contacts (tenant_id, phone)"))
    await asyncio.gather(*(inbound.handle(incoming(cid)) for _ in range(5)), return_exceptions=True)
    async with factory() as session:
        assert await session.scalar(sa.select(sa.func.count()).select_from(Contact)) == 1


async def test_duplicate_channel_migration_keeps_the_connected_one(service_db):
    import importlib.util
    from pathlib import Path

    path = Path(__file__).parents[1] / "migrations/versions/0032_unique_channel_account.py"
    spec = importlib.util.spec_from_file_location("m0032", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)

    factory, _ = service_db
    tid, first = await seed(factory, "facebook")
    other_tid, second = await seed(factory, "facebook")
    async with factory() as session, session.begin():
        await session.execute(sa.update(Channel).values(external_id="page-1"))
        await session.execute(sa.update(Channel).where(Channel.id == first).values(status="disconnected"))
        await session.execute(sa.text(migration.DETACH_DUPLICATES))
    async with factory() as session:
        kept, detached = await session.get(Channel, second), await session.get(Channel, first)
        assert (kept.external_id, kept.status) == ("page-1", "connected")
        assert (detached.external_id, detached.meta) == (None, {"duplicate_external_id": "page-1"})


async def test_expiry_emails_are_sent_once_even_when_a_day_was_missed(service_db, monkeypatch):
    from datetime import timedelta

    from app.models import EmailNotification
    from app.services import notifications

    factory, _ = service_db
    mails = []

    async def send_email(*, recipient, subject, content):
        mails.append((recipient, subject))

    monkeypatch.setattr(notifications, "AsyncSessionLocal", factory)
    monkeypatch.setattr(notifications, "send_email", send_email)
    now = datetime.now(timezone.utc)
    async with factory() as session, session.begin():
        await (await session.connection()).run_sync(
            lambda c: Base.metadata.create_all(c, tables=[EmailNotification.__table__])
        )
        for name, left in (("soon", timedelta(hours=30)), ("later", timedelta(days=9)), ("over", timedelta(days=-1))):
            tenant = Tenant(name=name, slug=uuid.uuid4().hex, plan_expires_at=now + left)
            session.add(tenant)
            await session.flush()
            session.add(User(tenant_id=tenant.id, name=name, email=f"{name}@example.test", password_hash="x", role="client", status="active"))
    assert await notifications.send_plan_expiry_notifications() == 2
    assert await notifications.send_plan_expiry_notifications() == 0
    assert sorted(mails) == [
        ("over@example.test", "Paket ChatCepat Anda telah habis"),
        ("soon@example.test", "Paket ChatCepat Anda akan segera habis"),
    ]


@pytest.mark.asyncio
async def test_expired_plan_has_no_ai_tokens_until_renewed(service_db, monkeypatch):
    from app.repositories import ai_billing

    factory, _ = service_db
    tid = uuid.uuid4()
    expiry = "UPDATE tenants SET plan_expires_at = now() + make_interval(days => :d) WHERE id = :t"
    async with factory() as session, session.begin():
        await session.execute(sa.text(
            """CREATE TABLE ai_credit_buckets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid,
               source text, tokens_total bigint, tokens_used bigint DEFAULT 0, period_start timestamptz,
               expires_at timestamptz, note text, created_at timestamptz DEFAULT now())"""))
        await session.execute(sa.text(
            "CREATE UNIQUE INDEX ON ai_credit_buckets (tenant_id, period_start) WHERE source = 'plan'"))
        await session.execute(sa.text(
            """CREATE TABLE ai_usage (tenant_id uuid, feature text, model text, input_tokens int,
               output_tokens int, charged_tokens bigint, conversation_id uuid)"""))
        for tier, tokens in (("basic", 300), ("pro", 500), ("enterprise", 900)):
            await session.execute(sa.text(
                "INSERT INTO plans (id, name, slug, tier, price_idr, ai_tokens_monthly) "
                "VALUES (gen_random_uuid(), CAST(:n AS text), CAST(:n AS text), CAST(:n AS tenant_plan), 1, :k)"),
                {"n": tier, "k": tokens})
        session.add(Tenant(id=tid, name="T", slug=uuid.uuid4().hex, plan="pro", status="active"))
        await session.flush()

        async def spend(n):
            await ai_billing.charge(session, tid, feature="flow_reply", model="m", input_tokens=n,
                                    output_tokens=0, input_mult=1, output_mult=1)

        # Expired from the start of the month: nothing, not even Basic's allowance.
        await session.execute(sa.text(expiry), {"d": -1, "t": tid})
        assert await ai_billing.remaining(session, tid) == 0
        # Renewed in the same month: the full allowance comes back.
        await session.execute(sa.text(expiry), {"d": 30, "t": tid})
        assert await ai_billing.remaining(session, tid) == 500
        await spend(100)
        # Expires again: what is left of the plan is locked, a paid top-up is not.
        await session.execute(sa.text(expiry), {"d": -1, "t": tid})
        assert await ai_billing.remaining(session, tid) == 0
        await session.execute(sa.text(
            "INSERT INTO ai_credit_buckets (tenant_id, source, tokens_total, expires_at) "
            "VALUES (:t, 'topup', 50, now() + interval '90 days')"), {"t": tid})
        await spend(20)
        assert await ai_billing.remaining(session, tid) == 30
        # Upgrade mid-month: the bigger allowance applies, tokens already used still count.
        await session.execute(sa.text(expiry), {"d": 30, "t": tid})
        await session.execute(sa.text("UPDATE tenants SET plan = 'enterprise' WHERE id = :t"), {"t": tid})
        assert await ai_billing.remaining(session, tid) == 800 + 30

    # The provider already billed us, so an error after the answer keeps the charge.
    from app.ai import metered, registry
    from app.ai.llm import EchoProvider

    async def resolve(_session, _feature):
        return registry.Resolved(EchoProvider(), "m", 1, 1)

    monkeypatch.setattr(metered, "AsyncSessionLocal", factory)
    monkeypatch.setattr(registry, "resolve", resolve)
    with pytest.raises(RuntimeError):
        async with factory() as session, session.begin():
            assert await metered.chat(session, tid, "flow_reply", "s" * 40, "u" * 40)
            raise RuntimeError("later step failed")
    async with factory() as session, session.begin():
        assert await ai_billing.remaining(session, tid) < 800 + 30


async def test_reply_from_the_phone_app_is_recorded_and_silences_the_bot(service_db):
    factory, sent = service_db
    _, cid = await seed(factory, "wa_official")
    await inbound.handle(incoming(cid, channel_type="wa_official"))
    assert sent.await_count == 1  # the bot answers a normal message
    echo = incoming(cid, "Halo, ini Sari", channel_type="wa_official")
    echo.echo = True
    await inbound.handle(echo)
    await inbound.handle(echo)  # Meta can deliver it twice
    await inbound.handle(incoming(cid, "oke kak", channel_type="wa_official"))
    assert sent.await_count == 1  # nothing sent for the echo, and the bot stays quiet after it
    async with factory() as session:
        conv = (await session.scalars(sa.select(Conversation))).one()
        assert (conv.handler, conv.unread_count) == ("agent", 1)
        rows = (await session.scalars(sa.select(Message).where(Message.sender == "agent"))).all()
        assert [(m.body, m.direction, m.status) for m in rows] == [("Halo, ini Sari", "outbound", "sent")]


async def test_phone_reply_to_a_new_person_is_no_broadcast_consent(service_db):
    factory, _ = service_db
    _, cid = await seed(factory, "wa_official")
    echo = incoming(cid, "Halo", channel_type="wa_official")
    echo.echo = True
    await inbound.handle(echo)
    async with factory() as session:
        contact = (await session.scalars(sa.select(Contact))).one()
        assert contact.opt_in_status == "unknown"
