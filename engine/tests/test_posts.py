"""Postingan: AI answer parsing and publishing exactly once."""

import base64
import json
import os
import uuid

import httpx
import pytest
import pytest_asyncio
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.ai import metered, registry
from app.ai.llm import EchoProvider, ImageResult, OpenAIProvider, set_provider, reset_provider
from app.models import Base, Channel, Plan, SocialPost, SocialPostTarget, Tenant
from app.repositories import ai_billing
from app.services import post_publisher
from app.services.post_writer import PosterIn, WriterError, parse, parse_slides, poster_prompt


def test_parse_cleans_the_answer():
    draft = parse(
        "```json\n"
        + json.dumps(
            {
                "template": "job", "headline": "Admin Toko", "caption": "Kami mencari admin.",
                "points": ["Jujur", "", None, "Teliti", "a", "b", "c", "d"],
                "hashtags": ["#Loker Bandung", "lokerbandung", "Admin-Toko", "x", "y", "z", "w"],
                "time": "25:00", "footer": None,
            }
        )
        + "\n```"
    )
    assert draft.points == ["Jujur", "Teliti", "a", "b", "c"]
    assert draft.hashtags == ["#lokerbandung", "#admintoko", "#x", "#y", "#z"]
    assert draft.time == "" and draft.footer == ""


@pytest.mark.parametrize("raw", ["", "maaf, tidak bisa", '{"headline": "x"}', '{"headline": "x", "capt'])
def test_parse_refuses_a_broken_answer(raw):
    with pytest.raises(WriterError):
        parse(raw)


def test_no_image_model_without_a_provider_that_draws():
    set_provider(EchoProvider())
    try:
        assert registry._env_fallback("post_image") is None
        assert registry._env_fallback("post_writer") is not None
    finally:
        reset_provider()


def test_poster_prompt_quotes_the_text_and_numbers_the_pictures():
    png = base64.b64encode(b"png").decode()
    prompt, refs = poster_prompt(
        PosterIn(business="Rona", prompt="promo tas", headline="Tas Baru", points=["Kulit asli", " "], product=png, logo=png), "tas di meja"
    )
    assert refs == [b"png", b"png"]
    assert "Image 1 is the real product" in prompt and "Image 2 is the logo" in prompt
    assert '"Tas Baru"' in prompt and '"Kulit asli"' in prompt and '" "' not in prompt
    assert '"Rona"' not in prompt  # the logo stands for the name
    assert '"Rona"' in poster_prompt(PosterIn(business="Rona"), "")[0]
    assert poster_prompt(PosterIn(business="Rona", show_brand=False), "x")[0].count("contains no text") == 1


def test_gaps_left_by_the_model_are_dropped():
    draft = parse(json.dumps({"headline": "Loker", "caption": "x", "points": ["Lokasi: ...", "Kirim ke [nomor WA]", "Jujur"], "slides": [{"headline": "x"}]}))
    assert draft.points == ["Jujur"] and draft.slides == []


def test_carousel_slides_must_all_be_there():
    raw = json.dumps({"slides": [{"headline": "Rapikan CV", "background": "meja"}, {"headline": "Kirim"}, {"headline": "Lebih"}]})
    assert [s.headline for s in parse_slides(raw, 2)] == ["Rapikan CV", "Kirim"]
    with pytest.raises(WriterError):
        parse_slides(raw, 4)


def test_later_slides_follow_the_first_picture():
    png = base64.b64encode(b"png").decode()
    prompt, refs = poster_prompt(PosterIn(headline="Dua", slide=2, slides=3, style=png, logo=png), "x")
    assert refs == [b"png", b"png"] and "slide 2 of 3" in prompt
    assert "Image 1 is slide 1" in prompt and "Image 2 is the logo" in prompt
    shots = {n: poster_prompt(PosterIn(slide=n, slides=5, style=png), "x")[0].split("Composition of this slide: ")[1].split("\n")[0] for n in (2, 3, 4, 5)}
    assert len(set(shots.values())) == 4  # no two slides share a composition
    assert "carousel" not in poster_prompt(PosterIn(headline="Satu"), "x")[0]


@pytest.mark.asyncio
async def test_pictures_to_work_from_use_the_edit_endpoint():
    seen = []

    def answer(request):
        seen.append(request.url.path)
        return httpx.Response(200, json={"created": 1, "data": [{"b64_json": "eA=="}]})

    provider = OpenAIProvider("k", "chat", "embed", "http://ai.test/v1")
    provider.client = provider.client.with_options(http_client=httpx.AsyncClient(transport=httpx.MockTransport(answer)))
    assert (await provider.image("x", "m")).b64 == "eA=="
    assert (await provider.image("x", "m", [b"png"])).b64 == "eA=="
    assert seen == ["/v1/images/generations", "/v1/images/edits"]


@pytest.mark.asyncio
async def test_a_picture_is_charged_with_the_image_multiplier(monkeypatch):
    class Session:
        def begin(self):
            return self

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            return None

    class Painter:
        async def image(self, prompt, model, references=()):
            return ImageResult(b64="eA==", input_tokens=60, output_tokens=1400)

    async def resolve(session, feature):
        return registry.Resolved(Painter(), "img", 10, 10)

    async def balance(session, tenant_id):
        return left

    async def charge(session, tenant_id, **kw):
        charged.append(kw)

    charged, tenant = [], uuid.uuid4()
    monkeypatch.setattr(metered, "AsyncSessionLocal", Session)
    monkeypatch.setattr(registry, "resolve", resolve)
    monkeypatch.setattr(metered.billing, "remaining", balance)
    monkeypatch.setattr(metered.billing, "charge", charge)
    left = 1
    assert await metered.image(tenant, "x") == "eA=="
    assert [(c["feature"], ai_billing.cost(c["input_tokens"], c["output_tokens"], c["input_mult"], c["output_mult"])) for c in charged] == [("post_image", 14600)]
    left = 0
    with pytest.raises(metered.QuotaExceeded):
        await metered.image(tenant, "x")
    assert len(charged) == 1


@pytest_asyncio.fixture
async def posts_db(monkeypatch):
    dsn = os.getenv("SOCIAL_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("requires isolated SOCIAL_TEST_DATABASE_URL")
    dsn = dsn.replace("postgres://", "postgresql+asyncpg://", 1).split("?")[0]
    admin = create_async_engine(dsn)
    schema = "posts_test_" + uuid.uuid4().hex
    async with admin.begin() as c:
        await c.execute(sa.text(f"CREATE SCHEMA {schema}"))
    engine = create_async_engine(dsn, connect_args={"server_settings": {"search_path": schema}})
    names = {"plans", "tenants", "users", "ai_agents", "flows", "channels", "social_posts", "social_post_targets"}
    tables = [t for t in Base.metadata.tables.values() if t.name in names]

    def create(sync):
        for table in tables:
            for column in table.columns:
                if isinstance(column.type, sa.Enum):
                    column.type.create(sync, checkfirst=True)
        Base.metadata.create_all(sync, tables=tables)

    async with engine.begin() as c:
        await c.run_sync(create)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(post_publisher, "AsyncSessionLocal", maker)
    yield maker
    await engine.dispose()
    async with admin.begin() as c:
        await c.execute(sa.text(f"DROP SCHEMA {schema} CASCADE"))
    await admin.dispose()


async def _post(maker, *, minutes: int, status: str = "scheduled") -> uuid.UUID:
    async with maker() as s, s.begin():
        tenant = Tenant(name="T", slug=uuid.uuid4().hex)
        s.add(tenant)
        await s.flush()
        channel = Channel(tenant_id=tenant.id, type="facebook", name="FB", credentials={})
        when = (await s.scalar(sa.select(sa.func.now()))) + sa.func.make_interval(0, 0, 0, 0, 0, minutes)
        post = SocialPost(tenant_id=tenant.id, caption="Halo", hashtags=["#a"], images=["/uploads/x.jpg"], status=status, scheduled_at=when)
        s.add_all([channel, post])
        await s.flush()
        target = SocialPostTarget(tenant_id=tenant.id, post_id=post.id, channel_id=channel.id)
        s.add(target)
        await s.flush()
        return target.id


async def _run(maker, handler) -> int:
    calls = 0

    def answer(request):
        nonlocal calls
        calls += 1
        return handler(request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as client:
        for _ in range(3):
            await post_publisher.publish_next(client)
    return calls


async def _state(maker, target_id):
    async with maker() as s:
        return await s.get(SocialPostTarget, target_id)


@pytest.mark.asyncio
async def test_due_post_is_published_once(posts_db):
    due, later, draft = await _post(posts_db, minutes=-1), await _post(posts_db, minutes=60), await _post(posts_db, minutes=-1, status="draft")
    sent = []

    def ok(request):
        sent.append(json.loads(request.content))
        return httpx.Response(200, json={"id": "p_1", "permalink": "https://fb/1"})

    assert await _run(posts_db, ok) == 1
    assert sent[0]["caption"] == "Halo\n\n#a" and sent[0]["image_urls"][0].startswith("http")
    done = await _state(posts_db, due)
    assert (done.status, done.provider_post_id, done.permalink) == ("published", "p_1", "https://fb/1") and done.published_at
    assert (await _state(posts_db, later)).status == "pending"
    assert (await _state(posts_db, draft)).status == "pending"


@pytest.mark.asyncio
async def test_lost_answers_are_never_sent_again(posts_db):
    def timeout(request):
        raise httpx.ReadTimeout("slow")

    target = await _post(posts_db, minutes=-1)
    assert await _run(posts_db, timeout) == 1
    assert (await _state(posts_db, target)).status == "unknown"
    target = await _post(posts_db, minutes=-1)
    assert await _run(posts_db, lambda r: httpx.Response(422, json={"error": "x", "uncertain": True})) == 1
    assert (await _state(posts_db, target)).status == "unknown"


@pytest.mark.asyncio
async def test_refused_fails_and_unreachable_gateway_waits(posts_db):
    refused = await _post(posts_db, minutes=-1)
    assert await _run(posts_db, lambda r: httpx.Response(422, json={"error": "Belum ada izin", "uncertain": False})) == 1
    got = await _state(posts_db, refused)
    assert (got.status, got.error) == ("failed", "Belum ada izin")

    def down(request):
        raise httpx.ConnectError("down")

    waiting = await _post(posts_db, minutes=-1)
    assert await _run(posts_db, down) == 3
    assert (await _state(posts_db, waiting)).status == "pending"


@pytest.mark.asyncio
async def test_scheduled_post_stops_on_a_plan_without_posts(posts_db):
    target = await _post(posts_db, minutes=-1)
    async with posts_db() as s, s.begin():
        s.add(Plan(tier="pro", name="WA", slug="wa", limits={"channels": {"facebook": 0, "instagram": 0}}, feature_flags={}))
    assert await _run(posts_db, lambda r: httpx.Response(200, json={"id": "p"})) == 0
    got = await _state(posts_db, target)
    assert got.status == "failed" and "paket" in got.error
