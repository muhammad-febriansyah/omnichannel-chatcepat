"""Show "typing…" to the customer while the AI is still thinking.

Best effort and never stored: a lost signal only means no animation. The gateway turns
it into each platform's own indicator; the reply itself goes through message.outbound.
"""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from ..bus import publish_typing
from ..contracts.events import Party, TypingSignal

log = logging.getLogger("engine.typing")

# Seconds before the indicator is sent again, a little less than the platform keeps it.
REFRESH_SECONDS = {"telegram": 4, "wa_unofficial": 8}
REFRESH_DEFAULT = 15  # Meta: 20-25 seconds


@asynccontextmanager
async def show_typing(channel, contact, inbound):
    """Repeat the typing signal until the block ends."""
    if getattr(inbound, "comment", None) is not None:  # public comment: no chat to type in
        yield
        return
    done = asyncio.Event()
    task = asyncio.create_task(_repeat(channel, contact, inbound, done))
    try:
        yield
    finally:
        # Waited for, so no signal is published after the reply.
        done.set()
        await task


async def _repeat(channel, contact, inbound, done: asyncio.Event) -> None:
    try:
        signal = TypingSignal(
            channel_id=channel.id,
            to=Party(external_id=contact.external_id or contact.phone or "", phone=contact.phone),
            message_id=inbound.provider_message_id,
        ).model_dump_json()
        every = REFRESH_SECONDS.get(channel.type, REFRESH_DEFAULT)
        while not done.is_set():
            await publish_typing(signal)
            try:
                await asyncio.wait_for(done.wait(), every)
            except asyncio.TimeoutError:
                pass
    except Exception as e:  # the reply matters more than the animation
        log.warning("typing signal failed: %s", e)
