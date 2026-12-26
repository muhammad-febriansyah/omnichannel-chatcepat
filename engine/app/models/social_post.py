from __future__ import annotations

import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base, TimestampMixin, UUIDPkMixin


class SocialPost(UUIDPkMixin, TimestampMixin, Base):
    """A post written in ChatCepat (web writes it, the post worker publishes it)."""

    __tablename__ = "social_posts"

    tenant_id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(sa.Uuid, sa.ForeignKey("users.id", ondelete="SET NULL"))
    prompt: Mapped[str] = mapped_column(sa.Text, nullable=False, server_default="")
    caption: Mapped[str] = mapped_column(sa.Text, nullable=False, server_default="")
    hashtags: Mapped[list[str]] = mapped_column(ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'::text[]"))
    design: Mapped[dict | None] = mapped_column(JSONB)
    photos: Mapped[list[str]] = mapped_column(ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'::text[]"))
    images: Mapped[list[str]] = mapped_column(ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'::text[]"))
    status: Mapped[str] = mapped_column(sa.Text, nullable=False, server_default="draft")
    scheduled_at: Mapped[datetime | None] = mapped_column(sa.TIMESTAMP(timezone=True))


class SocialPostTarget(UUIDPkMixin, TimestampMixin, Base):
    """One account a post goes to. unknown = the connection broke while publishing: it may
    be live already, so it is never sent again on its own."""

    __tablename__ = "social_post_targets"
    __table_args__ = (sa.UniqueConstraint("post_id", "channel_id", name="uq_social_post_target"),)

    tenant_id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, sa.ForeignKey("social_posts.id", ondelete="CASCADE"), nullable=False)
    channel_id: Mapped[uuid.UUID] = mapped_column(sa.Uuid, sa.ForeignKey("channels.id", ondelete="CASCADE"), nullable=False)
    status: Mapped[str] = mapped_column(sa.Text, nullable=False, server_default="pending")
    provider_post_id: Mapped[str | None] = mapped_column(sa.Text)
    permalink: Mapped[str | None] = mapped_column(sa.Text)
    error: Mapped[str | None] = mapped_column(sa.Text)
    published_at: Mapped[datetime | None] = mapped_column(sa.TIMESTAMP(timezone=True))
