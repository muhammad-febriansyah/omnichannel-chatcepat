"""Platform website settings (written by web; mirrored here so the metadata matches migration 0031)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class PlatformSettings(Base):
    """Single global row (id = 1): public site branding, SEO, contact, maps, socials."""

    __tablename__ = "platform_settings"

    id: Mapped[int] = mapped_column(sa.SmallInteger, primary_key=True, server_default="1")
    web_settings: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")
    )
    updated_at: Mapped[datetime] = mapped_column(
        sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.func.now()
    )
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL")
    )
