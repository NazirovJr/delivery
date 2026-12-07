"""Realtime fan-out over Redis pub/sub.

Sync code (resolvers, admin actions, Celery tasks) calls publish(); websocket
subscriptions iterate subscribe(). Messages carry ids and an `origin`
("new" | "update" | "remove"); subscription resolvers reload fresh data, so a
message never carries stale order contents.

Without REDIS_URL (unit tests, quick local runs) an in-process broker is used,
which only reaches subscribers in the same process.
"""
import asyncio
import json
import logging
from collections import defaultdict

from django.conf import settings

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
            _local_loop.call_soon_threadsafe(q.put_nowait, payload)
        else:
            q.put_nowait(payload)


async def subscribe(*channels: str):
    """Async generator of payload dicts published on any of the channels."""
    if settings.REDIS_URL:
        import redis.asyncio as aioredis

        client = aioredis.Redis.from_url(settings.REDIS_URL)
        ps = client.pubsub()
        await ps.subscribe(*channels)
        try:
            async for msg in ps.listen():
                if msg.get("type") == "message":
                    yield json.loads(msg["data"])
        finally:
            await ps.unsubscribe(*channels)
            await ps.aclose()
            await client.aclose()
        return

    global _local_loop
    _local_loop = asyncio.get_running_loop()
    q: asyncio.Queue = asyncio.Queue()
    for c in channels:
        _local_queues[c].add(q)
    try:
        while True:
            yield await q.get()
    finally:
        for c in channels:
            _local_queues[c].discard(q)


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
