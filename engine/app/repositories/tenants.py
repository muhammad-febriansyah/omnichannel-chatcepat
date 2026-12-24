from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import Tenant


async def is_suspended(session: AsyncSession, tenant_id: uuid.UUID) -> bool:
    return await session.scalar(select(Tenant.status).where(Tenant.id == tenant_id)) == "suspended"
