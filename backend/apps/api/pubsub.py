"""Realtime fan-out over Redis pub/sub.

Sync code (resolvers, admin actions, Celery tasks) calls publish(); websocket
subscriptions iterate subscribe(). Messages carry ids and an `origin`
("new" | "update" | "remove"); subscription resolvers reload fresh data, so a
message never carries stale order contents.

With REDIS_URL, one async connection per process (_Hub) holds a single pubsub
and one reader task that fans messages out to per-subscriber bounded queues.
Without it (unit tests, quick local runs) an in-process broker is used, which
only reaches subscribers in the same process.
"""
import asyncio
import contextlib
import json
import logging
from collections import defaultdict
from contextvars import ContextVar

from django.conf import settings
from graphql import GraphQLError

log = logging.getLogger(__name__)

_local_queues: dict[str, set[asyncio.Queue]] = defaultdict(set)
_local_loop: asyncio.AbstractEventLoop | None = None
_sync_client = None


def _redis_sync():
    global _sync_client
    if _sync_client is None:
        import redis

        _sync_client = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=3, socket_timeout=3)
    return _sync_client


def publish(channel: str, payload: dict) -> None:
    data = json.dumps(payload, default=str)
    if settings.REDIS_URL:
        try:
            _redis_sync().publish(channel, data)
        except Exception as e:  # realtime is best effort; apps also poll
            log.error("publish %s failed: %s", channel, e)
        return
    for q in list(_local_queues.get(channel, ())):
        if _local_loop and _local_loop.is_running():
            _local_loop.call_soon_threadsafe(_offer, q, payload)
        else:
            _offer(q, payload)


def _offer(q: asyncio.Queue, payload: dict) -> None:
    """Put without blocking; a slow consumer loses its oldest message (they only say "reload")."""
    if q.full():
        q.get_nowait()
        log.warning("subscriber queue full, dropped the oldest message")
    q.put_nowait(payload)


class ConnectionState:
    """Subscriptions open on one websocket connection."""

    def __init__(self):
        self.active = 0

    def acquire(self):
        if self.active >= settings.GRAPHQL_WS_MAX_SUBSCRIPTIONS:
            raise GraphQLError("Too many subscriptions on this connection", extensions={"code": "TOO_MANY_SUBSCRIPTIONS"})
        self.active += 1

    def release(self):
        self.active -= 1


# Set in on_connect (the handler task), so every operation task of the connection sees it
_connection: ContextVar[ConnectionState | None] = ContextVar("ws_connection", default=None)


def bind_connection() -> ConnectionState:
    state = ConnectionState()
    _connection.set(state)
    return state


class _Hub:
    """The process-wide Redis connection, reader task and channel -> queues map."""

    PING_EVERY = 30  # idle seconds before the reader probes the connection
    PONG_WITHIN = 10

    def __init__(self):
        self.loop = asyncio.get_running_loop()
        self.subs: dict[str, set[asyncio.Queue]] = {}
        self._client = None
        self._ps = None  # live pubsub, None while (re)connecting
        self._cmd = asyncio.Lock()  # serialises SUBSCRIBE/UNSUBSCRIBE with the (re)connect snapshot
        self._wake = asyncio.Event()
        self._task: asyncio.Task | None = None

    async def add(self, channels, q):
        new = []
        for c in channels:
            if c not in self.subs:
                self.subs[c] = set()
                new.append(c)
            self.subs[c].add(q)
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())
        self._wake.set()
        if new:
            await self._sync(subscribe=new)

    async def remove(self, channels, q):
        gone = []
        for c in channels:
            qs = self.subs.get(c)
            if qs is None:
                continue
            qs.discard(q)
            if not qs:
                del self.subs[c]
                gone.append(c)
        if gone:
            await self._sync(unsubscribe=gone)

    async def _sync(self, subscribe=(), unsubscribe=()):
        # Checked again under the lock: another task may have re-added or dropped the channel meanwhile
        try:
            async with self._cmd:
                if self._ps is None:
                    return  # the reader subscribes to everything on (re)connect
                if unsubscribe := [c for c in unsubscribe if c not in self.subs]:
                    await self._ps.unsubscribe(*unsubscribe)
                if subscribe := [c for c in subscribe if c in self.subs]:
                    await self._ps.subscribe(*subscribe)
        except Exception as e:  # a broken connection is noticed and rebuilt by the reader
            log.warning("redis pubsub command failed: %s", e)

    def _dispatch(self, msg):
        channel = msg["channel"]
        if isinstance(channel, bytes):
            channel = channel.decode()
        try:
            payload = json.loads(msg["data"])
        except ValueError:
            return
        for q in list(self.subs.get(channel, ())):
            _offer(q, payload)

    async def _run(self):
        import redis.asyncio as aioredis

        backoff = 0.5
        while True:
            try:
                if not self.subs:
                    self._wake.clear()
                    await self._wake.wait()
                    continue
                self._client = aioredis.Redis.from_url(
                    settings.REDIS_URL, socket_connect_timeout=3)
                ps = self._client.pubsub()
                async with self._cmd:
                    await ps.subscribe(*self.subs)
                    self._ps = ps
                backoff = 0.5
                # redis-py's health check PINGs and reads inside commands, colliding with this
                # reader, so it is off; liveness is probed here, the only place that reads.
                heard, pinged = self.loop.time(), None
                while True:
                    if not self.subs:  # nothing to read; keep the connection for the next subscriber
                        self._wake.clear()
                        await self._wake.wait()
                        heard, pinged = self.loop.time(), None
                        continue
                    now = self.loop.time()
                    if pinged is not None and now - pinged > self.PONG_WITHIN:
                        raise ConnectionError("no reply to PING")
                    if pinged is None and now - heard > self.PING_EVERY:
                        async with self._cmd:
                            await ps.ping()
                        pinged = now
                    msg = await ps.get_message(ignore_subscribe_messages=False, timeout=1.0)
                    if msg:
                        heard, pinged = self.loop.time(), None
                        if msg["type"] in ("message", "pmessage"):
                            self._dispatch(msg)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log.error("redis subscriber lost (%s), retrying in %.1fs", e, backoff)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2, 10)
            finally:
                self._ps = None
                client, self._client = self._client, None
                if client is not None:
                    with contextlib.suppress(Exception):
                        await client.aclose()

    async def close(self):
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError, Exception):
                await self._task
            self._task = None


_hub: _Hub | None = None


def _get_hub() -> _Hub:
    """The hub of the running loop (a new loop, as in tests, gets a new hub)."""
    global _hub
    loop = asyncio.get_running_loop()
    if _hub is None or _hub.loop is not loop:
        _hub = _Hub()
    return _hub


async def close_hub():
    global _hub
    if _hub is not None:
        await _hub.close()
        _hub = None


async def subscribe(*channels: str):
    """Async generator of payload dicts published on any of the channels."""
    conn = _connection.get()
    if conn:
        conn.acquire()
    try:
        q: asyncio.Queue = asyncio.Queue(maxsize=settings.GRAPHQL_WS_QUEUE_SIZE)
        if settings.REDIS_URL:
            hub = _get_hub()
            await hub.add(channels, q)
            try:
                while True:
                    yield await q.get()
            finally:
                await hub.remove(channels, q)
            return

        global _local_loop
        _local_loop = asyncio.get_running_loop()
        for c in channels:
            _local_queues[c].add(q)
        try:
            while True:
                yield await q.get()
        finally:
            for c in channels:
                _local_queues[c].discard(q)
    finally:
        if conn:
            conn.release()


# Channel names, in one place
def ch_order(order_id): return f"order.{order_id}"
def ch_user_orders(user_id): return f"user.{user_id}.orders"
def ch_restaurant_orders(restaurant_id): return f"restaurant.{restaurant_id}.orders"
def ch_rider_assign(rider_id): return f"rider.{rider_id}.assign"
def ch_zone_orders(zone_id): return f"zone.{zone_id}.orders"
def ch_rider_location(rider_id): return f"rider.{rider_id}.location"
def ch_chat(order_id): return f"chat.{order_id}"
def ch_office_orders(): return "office.orders"
def ch_office_inbox(): return "office.inbox"
def ch_office_chat(rider_id): return f"office.chat.{rider_id}"
