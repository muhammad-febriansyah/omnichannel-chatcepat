"""Posts written in ChatCepat and published to Facebook Pages / Instagram.

- social_posts: one post (caption, hashtags, poster design, final pictures, schedule).
- social_post_targets: one row per account it goes to, with that account's result.
- AI: two features, "post_writer" (caption) and "post_image" (poster background), and
  the model purpose "image".
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0035_social_posts"
down_revision: Union[str, None] = "0034_comment_indexes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _common() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.Uuid, sa.ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.func.now()),
    ]


def upgrade() -> None:
    op.create_table(
        "social_posts",
        *_common(),
        sa.Column("created_by", sa.Uuid, sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("prompt", sa.Text, nullable=False, server_default=""),
        sa.Column("caption", sa.Text, nullable=False, server_default=""),
        sa.Column("hashtags", postgresql.ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'::text[]")),
        sa.Column("design", postgresql.JSONB),  # poster fields; NULL = own photos only
        sa.Column("photos", postgresql.ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'::text[]")),
        # What is sent: the rendered poster (if any) followed by the photos.
        sa.Column("images", postgresql.ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'::text[]")),
        sa.Column("status", sa.Text, nullable=False, server_default="draft"),
        sa.Column("scheduled_at", sa.TIMESTAMP(timezone=True)),
        sa.CheckConstraint("status IN ('draft', 'scheduled')", name="ck_social_post_status"),
        sa.CheckConstraint("status = 'draft' OR scheduled_at IS NOT NULL", name="ck_social_post_schedule"),
    )
    op.create_index("idx_social_post_tenant_time", "social_posts", ["tenant_id", sa.text("created_at DESC"), "id"])
    op.create_table(
        "social_post_targets",
        *_common(),
        sa.Column("post_id", sa.Uuid, sa.ForeignKey("social_posts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("channel_id", sa.Uuid, sa.ForeignKey("channels.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.Text, nullable=False, server_default="pending"),
        sa.Column("provider_post_id", sa.Text),
        sa.Column("permalink", sa.Text),
        sa.Column("error", sa.Text),
        sa.Column("published_at", sa.TIMESTAMP(timezone=True)),
        sa.UniqueConstraint("post_id", "channel_id", name="uq_social_post_target"),
        sa.CheckConstraint(
            "status IN ('pending', 'publishing', 'published', 'failed', 'unknown')", name="ck_social_post_target_status"
        ),
    )
    # The worker looks for these across tenants every few seconds; the table stays small.
    op.create_index(
        "idx_social_post_target_open", "social_post_targets", ["status", "updated_at"],
        postgresql_where=sa.text("status IN ('pending', 'publishing')"),
    )

    op.drop_constraint("ck_ai_model_purpose", "ai_models", type_="check")
    op.create_check_constraint("ck_ai_model_purpose", "ai_models", "purpose IN ('chat', 'embedding', 'image')")
    op.execute("INSERT INTO ai_features (feature) VALUES ('post_writer'), ('post_image') ON CONFLICT DO NOTHING")


def downgrade() -> None:
    op.execute("DELETE FROM ai_features WHERE feature IN ('post_writer', 'post_image')")
    op.execute("DELETE FROM ai_models WHERE purpose = 'image'")
    op.drop_constraint("ck_ai_model_purpose", "ai_models", type_="check")
    op.create_check_constraint("ck_ai_model_purpose", "ai_models", "purpose IN ('chat', 'embedding')")
    op.drop_table("social_post_targets")
    op.drop_table("social_posts")
