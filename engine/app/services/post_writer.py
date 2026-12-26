"""AI for the Postingan page: a prompt becomes a poster text, caption, hashtags and a
suggested hour. Facts the user didn't give are asked for, never invented."""

from __future__ import annotations

import json
import re
import uuid
from typing import Annotated, Literal

from pydantic import Base64Bytes, BaseModel, BeforeValidator, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..ai import metered
from ..models import Product, Tenant

MAX_HASHTAGS = 5


class WriterError(ValueError):
    """The model's answer could not be used."""


def _text(limit: int):
    return Annotated[str, BeforeValidator(lambda v: str(v or "").strip()[:limit])]


def _texts(count: int, limit: int):
    def clean(v):
        items = v if isinstance(v, list) else []
        return [s for s in (str(x or "").strip()[:limit] for x in items) if s][:count]

    return Annotated[list[str], BeforeValidator(clean)]


def _hashtags(v) -> list[str]:
    tags = (re.sub(r"[^\w]", "", str(x), flags=re.UNICODE).lower() for x in (v if isinstance(v, list) else []))
    return [f"#{t}" for t in dict.fromkeys(tags) if t][:MAX_HASHTAGS]


class PostDraft(BaseModel):
    template: Literal["job", "promo", "product", "info", "greeting"] = "info"
    badge: _text(30) = ""
    headline: _text(60)
    subtitle: _text(90) = ""
    points: _texts(5, 70) = []
    footer: _text(90) = ""
    caption: _text(1800)
    hashtags: Annotated[list[str], BeforeValidator(_hashtags)] = []
    time: Annotated[str, BeforeValidator(lambda v: v if re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", str(v)) else "")] = ""
    background: _text(400) = ""
    missing: _texts(6, 80) = []


SYSTEM = """Kamu penulis konten media sosial untuk bisnis di Indonesia bernama "{business}".
Dari permintaan pengguna, buat SATU postingan untuk Facebook dan Instagram.

Aturan fakta (paling penting):
- Pakai hanya fakta dari permintaan pengguna dan data produk di bawah.
- Jangan mengarang gaji, harga, diskon, syarat, tanggal, alamat, nomor telepon, email, atau link.
- Fakta penting yang belum ada: jangan ditulis di poster atau caption, jangan diganti titik-titik
  atau kurung. Tulis pertanyaannya di "missing", mis. "Nomor WhatsApp untuk melamar?".
- Jangan menulis janji umum yang tidak diminta, mis. "gaji kompetitif" atau "lingkungan dinamis".
- Untuk lowongan kerja jangan menulis batasan gender, agama, suku, atau penampilan yang tidak diminta.

Balas HANYA dengan satu objek JSON:
{{
  "template": "job" | "promo" | "product" | "info" | "greeting",
  "badge": "label pendek di poster, mis. LOWONGAN KERJA",
  "headline": "judul poster, maksimal 6 kata",
  "subtitle": "satu kalimat pendek, boleh kosong",
  "points": ["maksimal 5 poin pendek untuk poster, boleh kosong"],
  "footer": "ajakan atau kontak bila diberikan, boleh kosong",
  "caption": "caption siap posting, ramah, rapi, 2 sampai 5 paragraf pendek, tanpa hashtag",
  "hashtags": ["maksimal 5, relevan"],
  "time": "jam posting yang disarankan, HH:MM WIB",
  "background": "isi foto utama yang cocok dengan permintaan ini, konkret: siapa atau benda apa, sedang apa, di mana, suasananya, mis. pemuda berkemeja putih tersenyum sambil memegang map lamaran di lobi kantor yang terang",
  "missing": ["pertanyaan untuk fakta yang belum ada"]
}}
Teks poster tanpa emoji. Bahasa Indonesia, kecuali pengguna meminta bahasa lain.
{products}"""


def parse(raw: str) -> PostDraft:
    start, end = raw.find("{"), raw.rfind("}")
    try:
        return PostDraft.model_validate(json.loads(raw[start : end + 1]))
    except (ValueError, ValidationError) as e:
        raise WriterError("Jawaban AI tidak lengkap. Coba lagi.") from e


async def write(session: AsyncSession, tenant_id: uuid.UUID, prompt: str) -> PostDraft | None:
    """None = AI off. Raises metered.QuotaExceeded or WriterError."""
    business = await session.scalar(select(Tenant.name).where(Tenant.id == tenant_id))
    products = (
        await session.execute(
            select(Product.name, Product.price_idr)
            .where(Product.tenant_id == tenant_id, Product.active.is_(True))
            .order_by(Product.created_at.desc())
            .limit(30)
        )
    ).all()
    listing = "\n".join(f"- {n}: Rp{p:,}".replace(",", ".") for n, p in products)
    system = SYSTEM.format(business=business or "", products=f"\nData produk:\n{listing}" if listing else "")
    result = await metered.chat(session, tenant_id, "post_writer", system, prompt)
    return None if result is None else parse(result.text)


BACKGROUND_STYLE = (
    "Background picture for a social media poster, vertical. {idea}. "
    "Clean and modern with soft light and calm empty space for text that is added later. "
    "Strictly no text, letters, numbers, logos or watermarks."
)


class PosterIn(BaseModel):
    """What the finished picture must show. Texts are drawn word for word."""

    business: str = Field("", max_length=200)
    prompt: str = Field("", max_length=2000)
    badge: str = Field("", max_length=30)
    headline: str = Field("", max_length=60)
    subtitle: str = Field("", max_length=90)
    points: list[Annotated[str, Field(max_length=70)]] = Field([], max_length=5)
    footer: str = Field("", max_length=90)
    color: str = Field("#0f52ba", pattern=r"^#[0-9a-fA-F]{6}$")
    show_brand: bool = True
    product: Base64Bytes | None = None  # PNG of the real product
    logo: Base64Bytes | None = None  # PNG


def poster_prompt(p: PosterIn, idea: str) -> tuple[str, list[bytes]]:
    """Prompt for a finished post picture, text included, and the pictures it refers to."""
    references: list[bytes] = []
    brand = ""
    notes = []
    if p.product:
        references.append(p.product)
        notes.append(f"Image {len(references)} is the real product. It is the main subject: keep its shape, colors and details exactly as they are.")
    if p.show_brand and p.logo:
        references.append(p.logo)
        notes.append(f"Image {len(references)} is the logo of the business. Place it once, small, in a top corner, without changing it.")
    elif p.show_brand:
        brand = p.business
    texts = [
        ("Business name, small, at the top", brand),
        ("Label", p.badge),
        ("Headline, the largest text", p.headline),
        ("Subheadline", p.subtitle),
        *(("List item", x) for x in p.points),
        ("Call to action, in a button or bar", p.footer),
    ]
    lines = [f'- {role}: "{text.strip()}"' for role, text in texts if text.strip()]
    wording = (
        "Text in the picture, verbatim, with correct spelling and no other words:\n" + "\n".join(lines)
        if lines
        else "The picture contains no text."
    )
    return "\n".join(
        [
            "Design one finished social media post picture, portrait 4:5, ready to publish on Instagram and Facebook "
            "for a business in Indonesia. It must look like the work of a professional graphic designer.",
            f"The owner asked for: {p.prompt.strip()}" if p.prompt.strip() else "",
            f"Main visual: {idea.strip()}" if idea.strip() else "",
            *notes,
            "Style: one strong photorealistic subject that fits the request, bright and modern, with a clean area for "
            "the text and a clear hierarchy. List items get neat icons or check marks. "
            f"Main accent color {p.color}. All text is large enough to read on a phone and stays well inside the edges.",
            wording,
            "Leave signs, screens and papers in the scene blank. Beyond the text above, do not add prices, numbers, "
            "dates, contact details, logos or watermarks. Do not depict a real, identifiable person.",
        ]
    ).replace("\n\n", "\n"), references
