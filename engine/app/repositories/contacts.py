from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import Contact


async def get_or_create(
    session: AsyncSession,
    tenant_id: uuid.UUID,
    *,
    external_id: str | None,
    phone: str | None,
    name: str | None,
    opt_in_status: str = "opted_in",
    opt_in_source: str = "inbound",
) -> Contact:
    """Cari kontak per tenant (by external_id lalu phone), atau buat baru.

    Default: kontak yang chat duluan = inbound → opted_in (consent implisit, docs/prd/07).
    Untuk percakapan yang dimulai agen (click_to_chat) consent belum tentu ada →
    pemanggil set opt_in_status="unknown", opt_in_source="click_to_chat".
    """
    stmt = select(Contact).where(Contact.tenant_id == tenant_id)
    contact: Contact | None = None
    if external_id:
        contact = await session.scalar(stmt.where(Contact.external_id == external_id))
    if contact is None and phone:
        # WhatsApp Official sends "+62…", the app and QR numbers use "62…": same person.
        # Without this a STOP lands on a second contact and the first keeps getting broadcasts.
        bare = phone.removeprefix("+")
        contact = await session.scalar(
            stmt.where(Contact.phone.in_([bare, f"+{bare}"])).order_by(Contact.phone != phone).limit(1)
        )

    if contact is not None:
        if name and not contact.name:
            contact.name = name
        contact.last_contacted_at = datetime.now(timezone.utc)
        return contact

    contact = Contact(
        tenant_id=tenant_id,
        external_id=external_id,
        phone=phone,
        name=name,
        opt_in_status=opt_in_status,
        opt_in_source=opt_in_source,
        opt_in_at=datetime.now(timezone.utc) if opt_in_status == "opted_in" else None,
        last_contacted_at=datetime.now(timezone.utc),
    )
    try:
        async with session.begin_nested():
            session.add(contact)
    except IntegrityError:
        # Another message of the same person created the contact at the same moment.
        existing = await session.scalar(stmt.where(Contact.phone == phone)) if phone else None
        if existing is None:
            raise
        return existing
    return contact
