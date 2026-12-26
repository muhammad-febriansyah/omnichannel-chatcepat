"""Post worker: publishes scheduled Facebook/Instagram posts. Runs inside the broadcast
worker process (its own task, so a long broadcast never delays a post)."""

from __future__ import annotations

import asyncio
import logging

import httpx

from ..services.post_publisher import publish_next

log = logging.getLogger("engine.posts.worker")

POLL_INTERVAL_S = 5


async def run() -> None:
    async with httpx.AsyncClient() as client:
        while True:
            try:
                while await publish_next(client):
                    pass
            except Exception:
                log.exception("post worker tick failed")
            await asyncio.sleep(POLL_INTERVAL_S)
