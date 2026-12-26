"""AI for the Postingan page: a prompt becomes a poster text, caption, hashtags and a
suggested hour. Facts the user didn't give are asked for, never invented."""

from __future__ import annotations

import json
import re
import uuid
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ValidationError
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
  "background": "in English: a photo or illustration that suits the poster background; no text, no logos, no recognizable people",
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
