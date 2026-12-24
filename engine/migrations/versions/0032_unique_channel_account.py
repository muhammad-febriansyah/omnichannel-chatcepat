"""One provider account (WA number, Page, IG account, bot) = one channel, platform-wide.

Webhooks find their channel by (type, external_id). Two rows for the same account would
send one tenant's messages to another. The web checks this first; the index also stops
two requests at the same moment. wa_unofficial is left out: it is not looked up this way.

Existing duplicates: the connected, oldest channel keeps the account. The others are set
to disconnected and remember the account id in meta.duplicate_external_id.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0032_unique_channel_account"
down_revision: Union[str, None] = "0031_platform_settings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DETACH_DUPLICATES = """
    UPDATE channels c
    SET meta = c.meta || jsonb_build_object('duplicate_external_id', c.external_id),
        external_id = NULL, status = 'disconnected', updated_at = now()
    FROM (
        SELECT id, row_number() OVER (
            PARTITION BY type, external_id
            ORDER BY (status = 'connected') DESC, created_at, id
        ) AS n
        FROM channels WHERE external_id IS NOT NULL AND type <> 'wa_unofficial'
    ) d
    WHERE d.id = c.id AND d.n > 1
    RETURNING c.id, c.tenant_id, c.type
"""


def upgrade() -> None:
    for row in op.get_bind().execute(sa.text(DETACH_DUPLICATES)):
        print(f"channel ganda diputus: {row.id} (tenant {row.tenant_id}, {row.type})")
    op.create_index(
        "uq_channel_account",
        "channels",
        ["type", "external_id"],
        unique=True,
        postgresql_where=sa.text("external_id IS NOT NULL AND type <> 'wa_unofficial'"),
    )


def downgrade() -> None:
    op.drop_index("uq_channel_account", table_name="channels")
