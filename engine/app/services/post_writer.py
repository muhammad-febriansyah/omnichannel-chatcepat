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
MAX_SLIDES = 5  # keep in step with web/lib/posting.ts


class WriterError(ValueError):
    """The model's answer could not be used."""


# "Lokasi: ..." or "[nomor WA]": a gap the model was told not to leave.
_GAP = re.compile(r"\.{3}|…|\[[^\]]*\]|_{2,}")


def _text(limit: int):
    return Annotated[str, BeforeValidator(lambda v: str(v or "").strip()[:limit])]


def _texts(count: int, limit: int):
    def clean(v):
        items = v if isinstance(v, list) else []
        return [s for s in (str(x or "").strip()[:limit] for x in items) if s and not _GAP.search(s)][:count]

    return Annotated[list[str], BeforeValidator(clean)]


def _hashtags(v) -> list[str]:
    tags = (re.sub(r"[^\w]", "", str(x), flags=re.UNICODE).lower() for x in (v if isinstance(v, list) else []))
    return [f"#{t}" for t in dict.fromkeys(tags) if t][:MAX_HASHTAGS]


class SlideDraft(BaseModel):
    headline: _text(60)
    subtitle: _text(90) = ""
    points: _texts(5, 70) = []
    footer: _text(90) = ""
    background: _text(400) = ""


class SlidesDraft(BaseModel):
    slides: list[SlideDraft]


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
    slides: list[SlideDraft] = []  # after the first one, for a carousel


SYSTEM = """Kamu penulis konten media sosial untuk bisnis di Indonesia bernama "{business}".
Dari permintaan pengguna, buat SATU postingan untuk Facebook dan Instagram.

Aturan fakta (paling penting):
- Pakai hanya fakta dari permintaan pengguna dan data produk di bawah.
- Jangan mengarang posisi, lokasi, pendidikan, pengalaman, gaji, harga, diskon, syarat, tanggal, alamat,
  nomor telepon, email, atau link. Contoh: permintaan "buat postingan untuk pencari kerja" tidak menyebut
  posisi atau kota, jadi poster tidak boleh berisi "Posisi: ..." atau "Lokasi: ...". Isi "points" dengan
  ajakan atau tips umum seperti "Siapkan CV terbaikmu", atau kosongkan.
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


# Asked separately, so a long carousel never cuts the caption off at the answer limit.
SLIDES = """Kamu perancang carousel media sosial untuk bisnis di Indonesia bernama "{business}".
Slide 1 (sampul) sudah jadi. Buat isi slide 2 sampai {total}, jadi tepat {count} slide lagi.

Aturan:
- Pakai hanya fakta dari permintaan, slide 1, dan caption. Jangan mengarang posisi, lokasi, gaji,
  harga, diskon, syarat, tanggal, alamat, nomor telepon, email, atau link.
- Satu slide satu gagasan, berurutan, dan tidak mengulang isi slide lain.
- Jangan membuat slide tentang budaya, manfaat, fasilitas, keunggulan bisnis atau produknya, kecuali
  faktanya disebut pengguna. Itu janji yang belum tentu benar.
- Kalau faktanya sedikit, isi dengan tips umum untuk pembaca, mis. untuk pelamar kerja: "Rapikan CV
  Anda", "Siapkan diri untuk wawancara".
- Slide terakhir berisi ajakan bertindak.
- "background" tiap slide wajib beda tempat, beda kegiatan, dan beda benda utama, juga dari slide 1.
  Jangan mengulang adegan rapat, laptop, atau orang tersenyum yang sudah dipakai slide lain.

Balas HANYA dengan satu objek JSON:
{{"slides": [{{
  "headline": "judul slide, maksimal 6 kata",
  "subtitle": "satu kalimat pendek, boleh kosong",
  "points": ["maksimal 4 poin pendek, boleh kosong"],
  "footer": "ajakan atau kontak, hanya di slide terakhir",
  "background": "isi foto slide ini, konkret dan berbeda dari slide lain: siapa atau benda apa, sedang apa, di mana"
}}]}}
Teks tanpa emoji. Bahasa sama dengan slide 1."""


def _json(model: type[BaseModel], raw: str):
    start, end = raw.find("{"), raw.rfind("}")
    try:
        return model.model_validate(json.loads(raw[start : end + 1]))
    except (ValueError, ValidationError) as e:
        raise WriterError("Jawaban AI tidak lengkap. Coba lagi.") from e


def parse(raw: str) -> PostDraft:
    return _json(PostDraft, raw).model_copy(update={"slides": []})


def parse_slides(raw: str, count: int) -> list[SlideDraft]:
    slides = _json(SlidesDraft, raw).slides[:count]
    if len(slides) < count:
        raise WriterError("Jawaban AI tidak lengkap. Coba lagi.")
    return slides


async def write(session: AsyncSession, tenant_id: uuid.UUID, prompt: str, slides: int = 1) -> PostDraft | None:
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
    # Said again next to the request: a vague one otherwise gets an invented position and city.
    ask = f"Permintaan: {prompt}\n\nIngat: tulis hanya fakta yang ada di permintaan ini. Yang tidak disebut masuk ke \"missing\"."
    result = await metered.chat(session, tenant_id, "post_writer", system, ask)
    if result is None:
        return None
    draft = parse(result.text)
    if slides > 1:
        cover = draft.model_dump_json(include={"badge", "headline", "subtitle", "points", "footer", "caption", "background"})
        ask = f"Permintaan: {prompt}\n\nSlide 1 dan caption: {cover}"
        rest = await metered.chat(
            session, tenant_id, "post_writer", SLIDES.format(business=business or "", total=slides, count=slides - 1), ask
        )
        if rest is not None:
            draft.slides = parse_slides(rest.text, slides - 1)
    return draft


# Slides 2 to 5 are drawn without seeing each other, so each gets its own camera and layout.
SHOTS = (
    "Close-up of hands and objects, seen from slightly above, with the text in the upper half.",
    "Wide shot of the whole place with the subject small on the right, and the text on the left.",
    "Side view of one subject on the left, and the text on the right.",
    "Objects laid out on a surface, seen straight from above, with the text on a plain panel in the middle.",
)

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
    slide: int = Field(1, ge=1, le=MAX_SLIDES)
    slides: int = Field(1, ge=1, le=MAX_SLIDES)
    style: Base64Bytes | None = None  # PNG of slide 1, for the slides after it


def poster_prompt(p: PosterIn, idea: str) -> tuple[str, list[bytes]]:
    """Prompt for a finished post picture, text included, and the pictures it refers to."""
    references: list[bytes] = []
    brand = ""
    notes = []
    if p.style:
        references.append(p.style)
        notes.append(
            f"Image {len(references)} is slide 1 of the same carousel. Continue its design so both clearly belong together: same "
            "colors, fonts, text sizes, shapes, light and photo style. If slide 1 shows a person or product, show the same one. This slide must "
            "not look like a copy: another place, pose, camera distance and layout, and none of the text of slide 1."
        )
    if p.slide > 1:
        notes.append(f"Composition of this slide: {SHOTS[p.slide - 2]}")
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
            f"It is slide {p.slide} of {p.slides} of a carousel{', the cover' if p.slide == 1 else ''}." if p.slides > 1 else "",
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
