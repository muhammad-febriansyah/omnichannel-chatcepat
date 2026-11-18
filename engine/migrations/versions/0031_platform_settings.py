"""Platform website settings: one global row (id = 1) for the public site's branding.

Before this, the landing/login branding lived in `tenants.settings.web_settings` of
whichever tenant was the "platform" one (env PLATFORM_TENANT_SLUG, else the oldest
tenant). Deleting or renaming that tenant silently changed the public site. Now it has
its own singleton row, edited only by the platform admin (web /admin/settings).

Tenant branding stays in `tenants.settings.web_settings` — untouched here.

Seed: default ChatCepat data, overlaid with whatever the platform tenant already had,
so edits made before this migration are kept.
"""

import json
import os
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision: str = "0031_platform_settings"
down_revision: Union[str, None] = "0030_referrals"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SEED = {
    "siteName": "ChatCepat",
    "tagline": "Satu Inbox untuk Semua Pelanggan",
    "description": (
        "Platform omnichannel chat dan AI sales untuk bisnis Indonesia. "
        "Satu inbox, balasan otomatis, penjualan lebih cepat."
    ),
    "logoUrl": "",
    "faviconUrl": "",
    "themeColor": "#1d4ed8",
    "seo": {
        "title": "ChatCepat — Omnichannel Inbox & AI Sales Agent",
        "description": (
            "Kelola WhatsApp, Instagram, Facebook, dan Telegram dari satu inbox. "
            "Balas otomatis dengan AI, broadcast patuh aturan, kolaborasi tim."
        ),
        "keywords": "whatsapp, omnichannel, customer service, broadcast, ai agent, chatbot, umkm",
        "ogImage": "",
        "indexable": True,
    },
    "social": {
        "instagram": "https://instagram.com/chatcepat",
        "facebook": "https://facebook.com/chatcepat",
        "twitter": "",
        "tiktok": "https://tiktok.com/@chatcepat",
        "youtube": "https://youtube.com/@chatcepat",
        "linkedin": "https://linkedin.com/company/chatcepat",
        "telegram": "",
        "whatsapp": "6281200000000",
    },
    "contact": {
        "email": "cs@chatcepat.id",
        "phone": "+62 812-0000-0000",
        "address": "Jakarta, Indonesia",
        "hours": "Senin–Jumat, 09.00–17.00 WIB",
    },
    "maps": {
        "embedUrl": "https://maps.google.com/maps?q=Jakarta%2C%20Indonesia&z=12&output=embed",
        "link": "https://maps.google.com/?q=Jakarta%2C%20Indonesia",
    },
    "tracking": {"ga4Id": "", "gtmId": "", "metaPixelId": ""},
    "footer": {
        "about": "",
        "copyright": "© {year} ChatCepat. Semua hak dilindungi.",
    },
}


def upgrade() -> None:
    op.create_table(
        "platform_settings",
        sa.Column("id", sa.SmallInteger, primary_key=True, server_default="1"),
        sa.Column("web_settings", JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column(
            "updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")
        ),
        sa.Column("updated_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.CheckConstraint("id = 1", name="ck_platform_settings_singleton"),
    )

    # Same tenant the web app used as "platform" until now: env slug, else the oldest.
    slug = os.environ.get("PLATFORM_TENANT_SLUG") or None
    op.execute(
        sa.text(
            """
            INSERT INTO platform_settings (id, web_settings)
            SELECT 1, CAST(:seed AS jsonb) || COALESCE(
                (SELECT CASE WHEN jsonb_typeof(t.settings -> 'web_settings') = 'object'
                             THEN t.settings -> 'web_settings' END
                 FROM (SELECT settings FROM tenants
                       WHERE CAST(:slug AS text) IS NULL OR slug = :slug
                       ORDER BY created_at LIMIT 1) t),
                '{}'::jsonb)
            """
        ).bindparams(seed=json.dumps(SEED), slug=slug)
    )


def downgrade() -> None:
    op.drop_table("platform_settings")
