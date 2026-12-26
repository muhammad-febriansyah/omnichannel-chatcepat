"""Indexes for the Komentar page.

Facebook/Instagram comments are ordinary messages tagged in the media column. The page
groups one tenant's comments by post and matches them with their replies; without these
partial indexes that scans every message of the tenant. Built CONCURRENTLY so a large
messages table keeps accepting writes.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0034_comment_indexes"
down_revision: Union[str, None] = "0033_merge_conversations"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_INDEXES = {
    "idx_msg_comment_post": (
        "(tenant_id, (media -> 'comment' ->> 'post_id'), created_at DESC) WHERE media ? 'comment'"
    ),
    "idx_msg_comment_reply": (
        "(tenant_id, (media -> 'comment_reply' ->> 'comment_id')) WHERE media ? 'comment_reply'"
    ),
}


def upgrade() -> None:
    with op.get_context().autocommit_block():
        for name, definition in _INDEXES.items():
            op.execute(f"CREATE INDEX CONCURRENTLY IF NOT EXISTS {name} ON messages {definition}")


def downgrade() -> None:
    with op.get_context().autocommit_block():
        for name in _INDEXES:
            op.execute(f"DROP INDEX CONCURRENTLY IF EXISTS {name}")
