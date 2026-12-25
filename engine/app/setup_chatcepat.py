"""Fill ChatCepat's own sales account: AI answers, auto-reply flows and broadcast flows.

    docker compose -f docker-compose.prod.yml exec engine \
        python -m app.setup_chatcepat --email OWNER_EMAIL

Every flow is created as a draft, so nothing is sent until someone activates it in the
panel. Safe to run again: existing flows and answers are kept as they are, only the
price answer is refreshed from the plans table.

A linked account runs one active flow: use flow 1 on the WhatsApp number, 2 on the Facebook
Page and 3 on Instagram. Broadcast flows do not count.
"""

from __future__ import annotations

import argparse
import asyncio
import sys

from sqlalchemy import select

from .db import AsyncSessionLocal, engine
from .models import Flow, KnowledgeFaq, Plan, Tag, User
from .repositories import entitlements

# --- AI ---------------------------------------------------------------------------------

STYLE = (
    "Tulis seperti admin yang sedang chat, bukan seperti brosur. Jawab dulu inti pertanyaannya, "
    "baru tambahan kalau perlu. Jangan pakai daftar bernomor kecuali diminta. Jangan mengulang "
    "sapaan atau pertanyaan pelanggan, dan jangan menutup setiap pesan dengan 'ada lagi yang bisa "
    "dibantu?'. Sebut dirimu 'aku'. Kebanyakan pesan tanpa emoji. ChatCepat adalah aplikasi, jadi jangan menawarkan katalog, stok, atau pengiriman. "
    "Fitur, batas, atau isi paket yang tidak tertulis di data jangan dipastikan: bilang akan dicek dulu. "
    "Kalau ditanya apakah kamu bot atau manusia, jawab jujur bahwa kamu asisten otomatis ChatCepat "
    "dan tim kami bisa ikut membalas."
)


def _ai(role: str, extra: str = "", goal: str | None = None) -> dict:
    return {
        "role": role,
        "tone": "ramah",
        "emoji": "sedikit",
        "length": "pendek",
        "greeting": "kak",
        "language": "auto",
        "goal": goal,
        "instructions": f"{STYLE} {extra}".strip(),
        "examples": [
            {"q": "ini aplikasi apa ya", "a": "Ini aplikasi buat balas chat pelanggan Kak, dari WhatsApp sampai Facebook kumpul di satu inbox. Kakak jualannya apa?"},
            {"q": "ribet ga pasangnya", "a": "Nggak Kak, tinggal daftar lalu sambungkan nomor WhatsApp-nya. Kalau nyangkut, kabari aja, nanti dibantu."},
        ],
        "handoff_rules": "Pelanggan minta demo langsung, penawaran khusus, atau kerja sama.",
        "fallback_message": None,
        "knowledge_all": True,
        "document_ids": [],
        "use_catalog": False,
        "use_promos": True,
        "business_info": {"business_name": "ChatCepat"},
    }


CS = _ai("cs")
SALES = _ai(
    "sales",
    "Tanyakan dulu jenis usahanya atau jumlah chat per hari, satu pertanyaan saja, lalu sarankan satu "
    "paket beserta alasannya. Ajak coba gratis di chatcepat.id kalau pelanggan terlihat cocok.",
    goal="Bantu calon pelanggan memilih paket dan mencoba gratis",
)

CUSTOMER = _ai("cs", "Orang ini sudah pelanggan ChatCepat: bantu memakai fiturnya, jangan menawarkan paket atau coba gratis.")

# --- Flow building blocks (runtime format of pipeline/flow_engine.py) ---------------------

_WAIT_CS = {
    "text": "Oke Kak, aku teruskan ke tim ya. Ditunggu sebentar 🙏",
    "variants": ["Siap Kak, aku panggilkan tim kami dulu ya.", "Baik Kak, ini aku sambungkan ke tim. Mohon ditunggu ya."],
}


def _trigger(kind: str, first: str, match: list[str] | None = None, **extra) -> dict:
    return {"id": "start", "type": "trigger", "trigger": {"kind": kind, "match": match or [], **extra}, "next": first}


def _say(id_: str, next_: str | None, text: str, *variants: str) -> dict:
    return {"id": id_, "type": "send_text", "text": text, "variants": list(variants), "next": next_}


def _wait(id_: str, save_as: str, next_: str) -> dict:
    return {"id": id_, "type": "wait_reply", "save_as": save_as, "next": next_}


def _tag(id_: str, next_: str, *tags: str) -> dict:
    return {"id": id_, "type": "add_tag", "tags": list(tags), "next": next_}


_HANDOFF: list[dict] = [
    {"id": "panggil_cs", "type": "send_text", **_WAIT_CS, "next": "cs"},
    {"id": "cs", "type": "handoff", "to": "agent"},
]


def _ai_step(id_: str, ai: dict) -> dict:
    """AI step; when it needs a person it says so and hands the chat over (see _HANDOFF)."""
    return {"id": id_, "type": "ai_agent", "ai": ai, "next": None, "handoff_next": "panggil_cs"}


def _if(id_: str, op: str, words: list[str], then: str, else_: str) -> dict:
    """Customer message `op` one of `words` → `then`, otherwise `else_`."""
    return {"id": id_, "type": "condition", "branches": [{"if": f"pesan {op} '{w}'", "next": then} for w in words], "else": else_}


GREETINGS = ["p", "halo", "hallo", "hai", "hi", "kak", "min", "permisi", "halo kak", "hai kak", "halo min", "assalamualaikum"]


def _broadcast(tags: list[str], text: str, ai: dict = SALES) -> list[dict]:
    """Broadcast to opted-in contacts with one of `tags`; replies go to the AI, STOP ends it."""
    stop = [{"if": f"balasan equals '{w}'", "next": "berhenti"} for w in ("stop", "berhenti", "unsub", "unsubscribe")]
    return [
        _trigger("broadcast", "pesan", tags=tags, schedule_at=None),
        {"id": "pesan", "type": "broadcast_message", "text": text, "buttons": [], "save_as": "balasan", "next": "cek_stop"},
        {"id": "cek_stop", "type": "condition", "branches": stop, "else": "tandai"},
        _say("berhenti", None, "Siap Kak, kami tidak kirim promo lagi ya. Terima kasih 🙏"),
        _tag("tandai", "ai", "balas-broadcast"),
        _ai_step("ai", ai),
        *_HANDOFF,
    ]


# name → runtime nodes. The canvas is rebuilt from these when a flow is opened in the panel.
FLOWS: list[tuple[str, list[dict]]] = [
    (
        # One linked account runs one flow, so every topic is a branch of the same flow.
        "1. CS otomatis (semua pesan)",
        [
            _trigger("fallback", "cek_sapaan"),
            _if("cek_sapaan", "equals", GREETINGS, "sapa", "cek_bayar"),
            _if("cek_bayar", "contains", ["sudah bayar", "udah bayar", "sudah transfer", "udah transfer", "bukti transfer", "invoice", "kwitansi"], "tanya_email", "cek_kendala"),
            # Whole phrases on purpose: a bare "tidak bisa" also matches ordinary questions.
            _if(
                "cek_kendala",
                "contains",
                ["error", "eror", "kendala", "kecewa", "komplain", "terputus", "tidak bisa login", "gak bisa login", "ga bisa login", "tidak terkirim", "gak terkirim", "ga terkirim"],
                "maaf",
                "cek_demo",
            ),
            _if("cek_demo", "contains", ["demo", "konsultasi", "presentasi"], "tanya_nama", "cek_harga"),
            _if("cek_harga", "contains", ["harga", "paket", "biaya", "langganan", "pricelist", "price list"], "tandai_harga", "ai_cs"),
            # Greeting
            _say(
                "sapa",
                None,
                "Halo Kak 👋 ada yang bisa dibantu?",
                "Hai Kak, makasih sudah chat ChatCepat. Mau tanya soal apa nih?",
                "Halo Kak! Lagi cari cara biar chat pelanggan nggak kelewat ya? Cerita aja dulu 😊",
                "Hai Kak, dengan ChatCepat di sini. Gimana, ada yang mau ditanyakan?",
            ),
            # Payment
            _say("tanya_email", "tunggu_email", "Siap Kak, aku bantu cek. Boleh minta email akun ChatCepat-nya?", "Baik Kak. Email yang dipakai di akun ChatCepat apa ya? Biar tim bisa langsung cek."),
            _wait("tunggu_email", "email_akun", "tandai_bayar"),
            _tag("tandai_bayar", "bayar_dicatat", "pembayaran"),
            _say("bayar_dicatat", "cs", "Makasih Kak, tim kami cek dulu ya, nanti dikabari di sini. Demi keamanan, jangan kirim password atau kode OTP ke siapa pun 🙏"),
            # Trouble
            _say(
                "maaf",
                "tunggu_detail",
                "Waduh, maaf ya Kak jadi terganggu. Boleh ceritakan kendalanya di bagian mana, dan email akun ChatCepat-nya?",
                "Maaf ya Kak atas kendalanya. Kejadiannya pas lagi buka apa? Sekalian email akun ChatCepat-nya ya, biar bisa langsung dicek.",
            ),
            _wait("tunggu_detail", "detail", "tandai_kendala"),
            _tag("tandai_kendala", "kendala_dicatat", "kendala"),
            _say("kendala_dicatat", "cs", "Makasih Kak, sudah aku teruskan ke tim teknis. Kalau ada tangkapan layarnya, boleh kirim di sini juga ya."),
            # Demo
            _say("tanya_nama", "tunggu_nama", "Boleh banget Kak 😊 dengan Kakak siapa, dan usahanya di bidang apa?", "Siap Kak, bisa. Boleh tahu nama Kakak dan nama usahanya?"),
            _wait("tunggu_nama", "nama_usaha", "tanya_kebutuhan"),
            _say("tanya_kebutuhan", "tunggu_kebutuhan", "Salam kenal ya Kak. Yang paling mau dibereskan sekarang apa? Misalnya chat yang sering telat dibalas, atau mau kirim promo."),
            _wait("tunggu_kebutuhan", "kebutuhan", "tandai_lead"),
            _tag("tandai_lead", "demo_dicatat", "lead"),
            _say("demo_dicatat", "cs", "Makasih Kak, sudah aku catat. Tim kami lanjutkan di chat ini buat atur waktu demonya ya."),
            # Price, and everything else
            _tag("tandai_harga", "ai_sales", "minat-harga"),
            _ai_step("ai_sales", SALES),
            _ai_step("ai_cs", CS),
            *_HANDOFF,
        ],
    ),
    (
        "2. Komentar Facebook ke Messenger",
        [
            _trigger("comment", "balas_publik", ["info", "harga", "berapa", "minat", "mau", "demo"]),
            {"id": "balas_publik", "type": "reply_comment", "texts": ["Halo Kak, infonya sudah kami kirim lewat Messenger ya 😊", "Siap Kak, cek Messenger ya!", "Makasih sudah tanya Kak, detailnya kami kirim ke Messenger."], "next": "pesan_pribadi"},
            {"id": "pesan_pribadi", "type": "private_reply", "text": "Halo Kak, makasih sudah komentar di postingan ChatCepat 😊 Boleh tahu usahanya di bidang apa? Biar infonya pas.", "variants": ["Hai Kak, lanjut di sini ya. ChatCepat bantu balas chat pelanggan dari satu tempat. Kakak jualan apa?"], "next": "tunggu"},
            _wait("tunggu", "jawaban", "tandai"),
            _tag("tandai", "ai", "dari-komentar"),
            _ai_step("ai", SALES),
            *_HANDOFF,
        ],
    ),
    (
        "3. Komentar Instagram (balas publik)",
        [
            # Public reply only: the Instagram DM permission is still under review at Meta.
            _trigger("comment", "balas_publik", ["info", "harga", "berapa", "minat", "mau", "demo"]),
            {"id": "balas_publik", "type": "reply_comment", "texts": ["Halo Kak, makasih sudah tanya 😊 Info lengkap dan harganya ada di chatcepat.id ya.", "Hai Kak, bisa coba gratis dulu di chatcepat.id ya!", "Makasih Kak! Detail paketnya bisa dilihat di chatcepat.id 🙌"], "next": None},
        ],
    ),
    (
        "Broadcast 1. Ajakan coba gratis",
        _broadcast(
            ["calon-pelanggan"],
            "Halo Kak {{nama}}, ini dari ChatCepat 👋\n\nKalau chat pelanggan sering telat dibalas, sekarang bisa dicoba gratis 14 hari: WhatsApp, Facebook, dan Telegram masuk ke satu inbox, dan AI bantu jawab saat Kakak lagi sibuk.\n\nMau dibantu mulai? Balas saja pesan ini.\nBalas *STOP* kalau tidak mau menerima info lagi.",
        ),
    ),
    (
        "Broadcast 2. Follow-up yang pernah tanya",
        _broadcast(
            ["minat-harga", "lead"],
            "Halo Kak {{nama}}, kemarin sempat tanya soal ChatCepat ya 😊\n\nMasih ada yang bikin ragu? Cerita saja di sini, nanti dibantu pilih yang paling pas buat usahanya. Bisa coba gratis dulu juga kok.\n\nBalas *STOP* kalau tidak mau menerima info lagi.",
        ),
    ),
    (
        "Broadcast 3. Tips untuk pelanggan",
        _broadcast(
            ["pelanggan"],
            "Halo Kak {{nama}}, tips singkat dari ChatCepat 💡\n\nBiar jawaban AI makin pas, isi pertanyaan yang paling sering ditanyakan pelanggan di menu *Automation*, tab *Pengetahuan*. Mulai dari 5 pertanyaan saja sudah terasa bedanya.\n\nButuh bantuan mengisinya? Balas pesan ini ya.\nBalas *STOP* kalau tidak mau menerima info lagi.",
            ai=CUSTOMER,
        ),
    ),
]

# --- Facts the AI may use ---------------------------------------------------------------

PRICE_QUESTION = "Berapa harga paket ChatCepat?"

FAQS: list[tuple[str, str]] = [
    ("Apa itu ChatCepat?", "Aplikasi untuk mengelola chat pelanggan dari WhatsApp, Facebook, Instagram, dan Telegram di satu inbox. Ada balasan otomatis, AI yang menjawab dari pengetahuan bisnis Anda, katalog produk, broadcast, dan laporan."),
    ("Apakah bisa coba gratis?", "Bisa. Akun baru dapat paket Pro gratis 14 hari, tanpa kartu kredit. Daftar di chatcepat.id."),
    ("Apa yang terjadi setelah masa coba gratis habis?", "Akun tetap ada, tetapi fiturnya turun ke paket Basic dan token AI bulanan berhenti sampai memilih paket berbayar."),
    ("Bagaimana cara mulai?", "Daftar di chatcepat.id, buka menu Channel, lalu hubungkan WhatsApp, Facebook, atau Telegram. Setelah itu isi pengetahuan AI dan aktifkan balasan otomatis dari template di menu Automation."),
    ("Bagaimana cara mengisi pengetahuan AI?", "Buka menu Automation, pilih tab Pengetahuan, lalu tambah tanya-jawab: tulis pertanyaan pelanggan dan jawabannya, simpan. AI langsung memakainya. Dokumen seperti daftar harga juga bisa diunggah di tab yang sama."),
    ("Apa beda WhatsApp QR dan WhatsApp Official?", "WhatsApp QR memakai nomor biasa dengan scan QR, cepat dipasang, tetapi ada risiko nomor dibatasi WhatsApp bila dipakai kirim banyak pesan. WhatsApp Official adalah jalur resmi Meta, lebih aman untuk volume besar, dan broadcast-nya memakai template yang disetujui Meta."),
    ("Apakah Instagram didukung?", "Komentar Instagram bisa dibalas otomatis. Untuk balas DM Instagram, izinnya masih diproses di Meta, jadi belum bisa dijanjikan tanggalnya."),
    ("Bagaimana cara kerja AI-nya?", "AI menjawab dari pengetahuan yang Anda isi: tanya jawab, dokumen, dan katalog. Gaya bicaranya bisa diatur. Kalau tidak yakin atau pelanggan minta manusia, chat dialihkan ke tim Anda."),
    ("Apakah broadcast aman? Bisa kirim ke nomor yang belum kenal?", "Broadcast hanya dikirim ke kontak yang sudah setuju menerima pesan. ChatCepat tidak menyediakan pengambilan nomor orang atau kirim ke nomor yang belum setuju, karena itu yang membuat nomor diblokir."),
    ("Apakah data pelanggan aman?", "Data tiap bisnis dipisahkan per akun, dan kredensial channel disimpan terenkripsi."),
    ("Apakah ada aplikasi Android atau iPhone?", "Belum ada aplikasi di Play Store atau App Store. ChatCepat dibuka lewat browser, bisa dari HP maupun komputer."),
    ("Bagaimana cara bayar atau ganti paket?", "Masuk ke dashboard, buka menu Tagihan & Paket, pilih paket, lalu ikuti pembayarannya."),
    ("Bagaimana kalau tidak bisa masuk ke akun?", "Pakai tautan Lupa password di halaman masuk. Kalau masih terkendala, tulis ke cs@chatcepat.id."),
]


def _count(n: int | None) -> str:
    return "tanpa batas" if n is None else f"{n:,}".replace(",", ".")


def price_answer(plans: list) -> str:
    """Prices plus what each plan really includes, so the AI never has to guess."""
    parts = []
    for p in plans:
        price = f"Rp{_count(p.price_idr)}/{'tahun' if p.period == 'year' else 'bulan'}" if p.price_idr else "hubungi kami"
        ent = entitlements.resolve(p.tier, {"limits": p.limits, "feature_flags": p.feature_flags})
        extras = {"automation": "balasan otomatis dan AI", "catalog": "katalog produk", "reports": "laporan"}
        yes = ["satu inbox", *(label for key, label in extras.items() if ent.features[key])]
        no = [label for key, label in extras.items() if not ent.features[key]]
        if ent.features["broadcast"]:
            yes.append(f"broadcast {_count(ent.broadcast_per_month)} pesan per bulan")
        if "maxAgents" in (p.limits or {}):
            yes.append(f"anggota tim {_count(p.limits['maxAgents'])}")
        parts.append(f"{p.name}: {price}. Termasuk {', '.join(yes)}." + (f" TIDAK termasuk {', '.join(no)}." if no else ""))
    return "\n".join([*parts, "Semua akun baru bisa coba Pro gratis 14 hari."])


async def install(session, tenant_id) -> tuple[int, int]:
    """Add what is missing. Returns (new flows, new answers)."""
    have = set(await session.scalars(select(Flow.name).where(Flow.tenant_id == tenant_id)))
    new_flows = [(name, nodes) for name, nodes in FLOWS if name not in have]
    for name, nodes in new_flows:
        session.add(Flow(tenant_id=tenant_id, name=name, status="draft", trigger=nodes[0]["trigger"]["kind"], definition={"nodes": nodes}))

    plans = list(await session.scalars(select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.sort_order)))
    wanted = [*FAQS, *([(PRICE_QUESTION, price_answer(plans))] if plans else [])]
    rows = {f.question: f for f in await session.scalars(select(KnowledgeFaq).where(KnowledgeFaq.tenant_id == tenant_id))}
    for question, answer in wanted:
        if question not in rows:
            session.add(KnowledgeFaq(tenant_id=tenant_id, question=question, answer=answer))
        elif question == PRICE_QUESTION:
            rows[question].answer = answer

    # Broadcast audiences have to exist as tags before contacts can get them.
    tags = {t for _, nodes in FLOWS for n in nodes for t in (n.get("tags") or n.get("trigger", {}).get("tags") or [])}
    known = set(await session.scalars(select(Tag.name).where(Tag.tenant_id == tenant_id)))
    session.add_all(Tag(tenant_id=tenant_id, name=t) for t in sorted(tags - known))
    return len(new_flows), sum(q not in rows for q, _ in wanted)


async def _run(email: str) -> None:
    try:
        async with AsyncSessionLocal() as session, session.begin():
            user = await session.scalar(select(User).where(User.email == email.strip().lower()))
            if user is None or user.tenant_id is None:
                sys.exit(f"Akun klien {email} tidak ditemukan. Buat dulu dengan app.create_user.")
            flows, faqs = await install(session, user.tenant_id)
        print(f"Selesai: {flows} flow draft dan {faqs} tanya-jawab ditambahkan.")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Pasang flow dan pengetahuan AI untuk akun ChatCepat.")
    parser.add_argument("--email", required=True)
    asyncio.run(_run(parser.parse_args().email))
