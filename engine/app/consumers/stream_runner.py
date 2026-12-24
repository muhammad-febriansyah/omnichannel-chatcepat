"""Shared loop for engine stream consumers: read, process, ack.

A message is acked only once it is processed, or when it can never be (bad payload,
a bug in processing). When the database or Redis is briefly unreachable the message
is retried with backoff and, if it still fails, left un-acked so the next start of
this consumer picks it up again. Inbound messages must not be lost (docs/prd/05).

With a `key` function, messages with different keys are processed side by side (one
slow AI answer must not hold up every other tenant); the same key stays in order.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable

from redis.exceptions import (
    ConnectionError as RedisConnectionError,
    TimeoutError as RedisTimeoutError,
)
from sqlalchemy.exc import DBAPIError, InterfaceError, OperationalError

from ..bus import ack, ensure_group, read_group

# Backoff between attempts on a transient error: 1, 2, 4, 8, 16, 30, 30 s (~1.5 min).
RETRY_DELAYS = (1, 2, 4, 8, 16, 30, 30)

# Each running message holds one database connection; the pool allows 15.
MAX_PARALLEL = 10
MAX_WAITING = 100


def is_transient(exc: BaseException) -> bool:
    """Errors that mean "try again later", not "this message is broken"."""
    if isinstance(exc, (OperationalError, InterfaceError)):
        return True
    if isinstance(exc, DBAPIError) and exc.connection_invalidated:
        return True
    return isinstance(
        exc,
        (RedisConnectionError, RedisTimeoutError, ConnectionError, OSError, asyncio.TimeoutError),
    )


async def _process(
    stream: str,
    msg_id: str,
    fields: dict[str, str],
    handle: Callable[[str], Awaitable[None]],
    log: logging.Logger,
    sleep: Callable[[float], Awaitable[None]],
) -> None:
    for attempt in range(len(RETRY_DELAYS) + 1):
        try:
            await handle(fields["data"])
        except Exception as exc:
            if not is_transient(exc):
                # Retrying will not help; ack so it does not block the stream forever.
                log.exception("gagal proses %s %s, dilewati", stream, msg_id)
                break
            if attempt == len(RETRY_DELAYS):
                # Still failing: leave it pending, the next start retries it.
                log.error("gagal proses %s %s (gangguan sementara), disimpan untuk diulang", stream, msg_id)
                return
            log.warning("gangguan sementara proses %s %s, ulangi: %s", stream, msg_id, exc)
            await sleep(RETRY_DELAYS[attempt])
            continue
        break
    await ack(stream, msg_id)


async def run_stream(
    stream: str,
    consumer: str,
    handle: Callable[[str], Awaitable[None]],
    log: logging.Logger,
    sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    key: Callable[[str], str] | None = None,
) -> None:
    await ensure_group(stream)
    if key is not None:
        lanes = _Lanes(lambda msg_id, fields: _process(stream, msg_id, fields, handle, log, sleep), key)
        try:
            await _read_loop(stream, consumer, lanes.submit, log, sleep)
        finally:
            await lanes.drain()
        return

    async def process(msg_id: str, fields: dict[str, str]) -> None:
        await _process(stream, msg_id, fields, handle, log, sleep)

    await _read_loop(stream, consumer, process, log, sleep)


class _Lanes:
    """Run messages concurrently, one at a time and in order per key."""

    def __init__(self, process: Callable[[str, dict[str, str]], Awaitable[None]], key: Callable[[str], str]):
        self._process = process
        self._key = key
        self._last: dict[str, asyncio.Task] = {}  # newest task per key
        self._tasks: set[asyncio.Task] = set()
        self._slots = asyncio.Semaphore(MAX_PARALLEL)

    async def submit(self, msg_id: str, fields: dict[str, str]) -> None:
        # Stop reading while too much is waiting; Redis keeps the rest.
        while len(self._tasks) >= MAX_WAITING:
            await asyncio.wait(self._tasks, return_when=asyncio.FIRST_COMPLETED)
        try:
            key = self._key(fields["data"])
        except Exception:
            key = ""  # broken payload: _process logs and acks it
        task = asyncio.create_task(self._run(self._last.get(key), msg_id, fields))
        self._last[key] = task
        self._tasks.add(task)
        task.add_done_callback(lambda t: self._finished(key, t))

    async def _run(self, before: asyncio.Task | None, msg_id: str, fields: dict[str, str]) -> None:
        if before is not None:
            await asyncio.wait([before])
        async with self._slots:
            await self._process(msg_id, fields)

    def _finished(self, key: str, task: asyncio.Task) -> None:
        self._tasks.discard(task)
        if self._last.get(key) is task:
            del self._last[key]
        if not task.cancelled() and task.exception() is not None:
            # Not acked (e.g. Redis down during ack): the next start retries it.
            logging.getLogger(__name__).error("pesan tidak selesai diproses", exc_info=task.exception())

    async def drain(self) -> None:
        if self._tasks:
            await asyncio.wait(self._tasks)


async def _read_loop(
    stream: str,
    consumer: str,
    process: Callable[[str, dict[str, str]], Awaitable[None]],
    log: logging.Logger,
    sleep: Callable[[float], Awaitable[None]],
) -> None:

    # First the messages this consumer read before but never acked (crash, or
    # given up during an outage), then new ones.
    cursor = "0"
    while True:
        try:
            pending = await read_group(stream, consumer, start_id=cursor, block_ms=None)
        except Exception:
            log.exception("baca pending %s gagal, retry", stream)
            await sleep(1)
            continue
        if not pending:
            break
        for msg_id, fields in pending:
            await process(msg_id, fields)
            cursor = msg_id

    while True:
        try:
            batch = await read_group(stream, consumer)
        except (RedisTimeoutError, RedisConnectionError):
            # Idle block or a network blip: normal, read again.
            continue
        except Exception:
            log.exception("read_group %s gagal, retry", stream)
            await sleep(1)
            continue
        for msg_id, fields in batch:
            await process(msg_id, fields)
