"""AI calls that respect the tenant's token balance and record usage.

Every tenant-facing AI call goes through here: pick the model for the feature
(registry), refuse when the balance is used up, then charge the tokens spent.
session=None (unit tests) skips billing.

Balance and charges use their own short transactions, never the caller's: the provider
bills us as soon as it answers, so an error later in the caller must not undo the charge,
and the balance rows must not stay locked while the AI is thinking.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from ..db import AsyncSessionLocal
from ..repositories import ai_billing as billing
from . import registry
from .llm import ChatResult, Turn, run_chat, run_embed


class QuotaExceeded(Exception):
    """The tenant has no AI tokens left this period."""


async def has_balance(session: AsyncSession | None, tenant_id: uuid.UUID) -> bool:
    if session is None:
        return True
    async with AsyncSessionLocal() as own, own.begin():
        return await billing.remaining(own, tenant_id) > 0


async def _charge(
    tenant_id: uuid.UUID, model: registry.Resolved, feature: str, input_tokens: int, output_tokens: int, conversation_id: uuid.UUID | None = None
) -> None:
    async with AsyncSessionLocal() as own, own.begin():
        await billing.charge(
            own,
            tenant_id,
            feature=feature,
            model=model.model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            input_mult=model.input_mult,
            output_mult=model.output_mult,
            conversation_id=conversation_id,
        )


async def chat(
    session: AsyncSession | None,
    tenant_id: uuid.UUID,
    feature: str,
    system: str,
    user: str,
    history: list[Turn] | None = None,
    conversation_id: uuid.UUID | None = None,
) -> ChatResult | None:
    """None = AI off for this feature. Raises QuotaExceeded when tokens ran out."""
    model = await registry.resolve(session, feature)
    if model is None:
        return None
    if not await has_balance(session, tenant_id):
        raise QuotaExceeded
    if session is None:
        return await run_chat(model.provider, system, user, history)
    return await run(model, tenant_id, feature, system, user, history, conversation_id)


async def run(
    model: registry.Resolved,
    tenant_id: uuid.UUID,
    feature: str,
    system: str,
    user: str,
    history: list[Turn] | None = None,
    conversation_id: uuid.UUID | None = None,
) -> ChatResult:
    """One charged chat call, for callers that already picked the model and checked the balance."""
    result = await run_chat(model.provider, system, user, history)
    await _charge(tenant_id, model, feature, result.input_tokens, result.output_tokens, conversation_id)
    return result


async def embed(
    session: AsyncSession | None, tenant_id: uuid.UUID, text: str
) -> list[float] | None:
    """Embedding vector, or None (no embedding model / no balance → keyword search)."""
    model = await registry.resolve(session, "embedding")
    if model is None or not await has_balance(session, tenant_id):
        return None
    try:
        vec, tokens = await run_embed(model.provider, text)
    except NotImplementedError:
        return None
    if session is not None:
        await _charge(tenant_id, model, "embedding", tokens, 0)
    return vec


async def image(tenant_id: uuid.UUID, prompt: str, references: Sequence[bytes] = ()) -> str | None:
    """Base64 picture, or None = no image model. Raises QuotaExceeded. Drawing takes up to
    a minute or two, so no database transaction stays open meanwhile."""
    async with AsyncSessionLocal() as session, session.begin():
        model = await registry.resolve(session, "post_image")
        if model is None or not hasattr(model.provider, "image"):
            return None
        if not await has_balance(session, tenant_id):
            raise QuotaExceeded
    result = await model.provider.image(prompt, model.model, references)
    await _charge(tenant_id, model, "post_image", result.input_tokens, result.output_tokens)
    return result.b64
