"""One conversation per contact and channel: merge the ones split by "Selesai".

A message after a conversation was resolved used to open a second conversation, so the
inbox listed the same person twice. The engine now reopens the old one; this moves the
messages of existing duplicates into the open (or else the latest) conversation.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0033_merge_conversations"
down_revision: Union[str, None] = "0032_unique_channel_account"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

STEPS = (
    """
    CREATE TEMP TABLE conv_merge ON COMMIT DROP AS
    SELECT id, keep_id FROM (
        SELECT id, first_value(id) OVER (
            PARTITION BY channel_id, contact_id
            ORDER BY (status <> 'resolved') DESC, last_message_at DESC NULLS LAST, created_at DESC, id
        ) AS keep_id
        FROM conversations
    ) c WHERE id <> keep_id
    """,
    """
    UPDATE conversations k
    SET last_message_at = o.last_message_at, last_message_preview = o.last_message_preview
    FROM (
        SELECT DISTINCT ON (m.keep_id) m.keep_id, c.last_message_at, c.last_message_preview
        FROM conv_merge m JOIN conversations c ON c.id = m.id
        WHERE c.last_message_at IS NOT NULL
        ORDER BY m.keep_id, c.last_message_at DESC
    ) o
    WHERE k.id = o.keep_id AND (k.last_message_at IS NULL OR k.last_message_at < o.last_message_at)
    """,
    "UPDATE messages t SET conversation_id = m.keep_id FROM conv_merge m WHERE t.conversation_id = m.id",
    "UPDATE ai_unanswered t SET conversation_id = m.keep_id FROM conv_merge m WHERE t.conversation_id = m.id",
    "UPDATE ai_usage t SET conversation_id = m.keep_id FROM conv_merge m WHERE t.conversation_id = m.id",
    # Last: deleting a conversation also deletes the messages still attached to it.
    "DELETE FROM conversations c USING conv_merge m WHERE c.id = m.id",
)


def upgrade() -> None:
    for step in STEPS:
        op.execute(sa.text(step))


def downgrade() -> None:
    pass  # which message belonged to which conversation is not kept
