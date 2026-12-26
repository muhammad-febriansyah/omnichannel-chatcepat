"""Publish scheduled Facebook/Instagram posts through the gateway.

Never posts twice: a target is claimed (publishing) before the call, and when the answer
is lost it becomes "unknown" for a person to check instead of being sent again.
"""

from __future__ import annotations

import logging
import uuid
from urllib.parse import urljoin

import httpx
import sqlalchemy as sa

from ..config import APP_BASE_URL, GATEWAY_URL, SERVICE_TOKEN
from ..db import AsyncSessionLocal
from ..repositories import entitlements

log = logging.getLogger("engine.posts")

LOST = "Koneksi terputus saat menerbitkan. Cek dulu di Facebook/Instagram sebelum mencoba lagi."
TIMEOUT_S = 180  # Instagram prepares every picture before publishing

_CLAIM = sa.text(
    """
    UPDATE social_post_targets t SET status = 'publishing', error = NULL, updated_at = now()
    FROM social_posts p
    WHERE p.id = t.post_id AND t.id = (
        SELECT t2.id FROM social_post_targets t2 JOIN social_posts p2 ON p2.id = t2.post_id
        WHERE t2.status = 'pending' AND p2.status = 'scheduled' AND p2.scheduled_at <= now()
        ORDER BY p2.scheduled_at, t2.id
        LIMIT 1 FOR UPDATE OF t2 SKIP LOCKED
    )
    RETURNING t.id, t.channel_id, t.tenant_id, p.caption, p.hashtags, p.images
    """
)

# A worker that died mid-call: nobody knows whether the post is live.
_ABANDONED = sa.text(
    """
    UPDATE social_post_targets SET status = 'unknown', error = :error, updated_at = now()
    WHERE status = 'publishing' AND updated_at < now() - interval '10 minutes'
    """
)


async def _finish(target_id: uuid.UUID, status: str, *, post_id=None, permalink=None, error=None) -> None:
    async with AsyncSessionLocal() as session, session.begin():
        await session.execute(
            sa.text(
                """
                UPDATE social_post_targets
                SET status = :status, provider_post_id = :post_id, permalink = :permalink, error = :error,
                    published_at = CASE WHEN :status = 'published' THEN now() END, updated_at = now()
                WHERE id = :id
                """
            ),
            {"id": target_id, "status": status, "post_id": post_id, "permalink": permalink, "error": error},
        )


def full_caption(caption: str, hashtags: list[str]) -> str:
    """Keep in step with fullCaption in web/lib/posting.ts."""
    return "\n\n".join(x for x in (caption.strip(), " ".join(hashtags)) if x)


async def publish_next(client: httpx.AsyncClient) -> bool:
    """Publish one due target. False = nothing (more) to do now."""
    async with AsyncSessionLocal() as session, session.begin():
        await session.execute(_ABANDONED, {"error": LOST})
        row = (await session.execute(_CLAIM)).first()
        plan = await entitlements.for_tenant(session, row.tenant_id) if row else None
    if row is None:
        return False
    # Scheduled before a downgrade: must not go out on a plan without posts.
    if not plan.features["posts"]:
        await _finish(row.id, "failed", error="Fitur Postingan tidak termasuk paket tenant ini")
        return True
    try:
        res = await client.post(
            f"{GATEWAY_URL}/posts/publish",
            headers={"X-Service-Token": SERVICE_TOKEN},
            json={
                "channel_id": str(row.channel_id),
                "tenant_id": str(row.tenant_id),
                "caption": full_caption(row.caption, row.hashtags),
                "image_urls": [urljoin(APP_BASE_URL + "/", u) for u in row.images],
            },
            timeout=TIMEOUT_S,
        )
        data = res.json()
        if not isinstance(data, dict):
            raise ValueError("not an object")
    except httpx.ConnectError:
        # The gateway never got it (restarting): safe to try again on the next round.
        log.warning("gateway unreachable, post target %s waits", row.id)
        await _finish(row.id, "pending")
        return False
    except (httpx.HTTPError, ValueError):
        log.exception("post target %s: no usable answer", row.id)
        await _finish(row.id, "unknown", error=LOST)
        return True
    if res.status_code == 200 and data.get("id"):
        await _finish(row.id, "published", post_id=data["id"], permalink=data.get("permalink") or None)
    elif data.get("uncertain"):
        await _finish(row.id, "unknown", error=LOST)
    else:
        await _finish(row.id, "failed", error=str(data.get("error") or f"HTTP {res.status_code}")[:500])
    return True
