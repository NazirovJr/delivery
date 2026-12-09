"""PERF-4: one shared Redis subscription per process, bounded queues, per-connection limit."""
import asyncio
import contextlib
import json
import os

import pytest
import pytest_asyncio
from graphql import GraphQLError

from apps.api import pubsub

REDIS = os.environ.get("REDIS_URL", "")


@pytest.fixture(params=["local", pytest.param("redis", marks=pytest.mark.skipif(not REDIS, reason="needs REDIS_URL"))])
def mode(request, settings):
    settings.REDIS_URL = REDIS if request.param == "redis" else ""
    pubsub._connection.set(None)
    return request.param


async def until(cond, timeout=5):
    for _ in range(int(timeout / 0.02)):
        if cond():
            return
        await asyncio.sleep(0.02)
    raise AssertionError("condition not reached")


async def start(gen):
    """Begin iterating; resolves with the first message."""
    task = asyncio.ensure_future(gen.__anext__())
    await asyncio.sleep(0.2)  # let it register (and the SUBSCRIBE reach Redis)
    return task


async def drop(task):
    """Cancel the reader, as Ariadne does when a client stops a subscription."""
    task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await task


async def numsub(channel):
    import redis.asyncio as aioredis

    async with aioredis.Redis.from_url(REDIS) as r:
        return (await r.pubsub_numsub(channel))[0][1]


async def send(mode, channel, payload):
    if mode == "redis":
        await asyncio.to_thread(pubsub.publish, channel, payload)
    else:
        pubsub.publish(channel, payload)


@pytest_asyncio.fixture
async def hub_cleanup():
    yield
    await pubsub.close_hub()


@pytest.mark.asyncio
async def test_subscribers_on_one_channel_share_one_redis_subscription(mode, hub_cleanup):
    ch = "perf4.shared"
    a, b = pubsub.subscribe(ch), pubsub.subscribe(ch)
    ta, tb = await start(a), await start(b)
    if mode == "redis":
        assert await numsub(ch) == 1
        assert len(pubsub._hub.subs[ch]) == 2
    await send(mode, ch, {"order": 1})
    assert await asyncio.wait_for(ta, 5) == {"order": 1}
    assert await asyncio.wait_for(tb, 5) == {"order": 1}
    await a.aclose()
    await b.aclose()


@pytest.mark.asyncio
async def test_channel_is_unsubscribed_when_the_last_subscriber_leaves(hub_cleanup, settings):
    if not REDIS:
        pytest.skip("needs REDIS_URL")
    settings.REDIS_URL = REDIS
    ch = "perf4.leave"
    a, b = pubsub.subscribe(ch), pubsub.subscribe(ch)
    ta, tb = await start(a), await start(b)
    await drop(ta)
    assert await numsub(ch) == 1  # b still listens
    await drop(tb)
    await until(lambda: not pubsub._hub.subs)
    for _ in range(100):
        if await numsub(ch) == 0:
            break
        await asyncio.sleep(0.05)
    assert await numsub(ch) == 0
    # the shared connection is reusable afterwards
    c = pubsub.subscribe(ch)
    tc = await start(c)
    await send("redis", ch, {"again": 1})
    assert await asyncio.wait_for(tc, 5) == {"again": 1}
    await c.aclose()


@pytest.mark.asyncio
async def test_connection_limit_applies_per_websocket_connection(mode, settings, hub_cleanup):
    settings.GRAPHQL_WS_MAX_SUBSCRIPTIONS = 2
    pubsub.bind_connection()
    first, second = pubsub.subscribe("perf4.l1"), pubsub.subscribe("perf4.l2")
    t1, t2 = await start(first), await start(second)
    with pytest.raises(GraphQLError, match="Too many"):
        await pubsub.subscribe("perf4.l3").__anext__()
    await drop(t1)  # frees a slot
    third = pubsub.subscribe("perf4.l3")
    t3 = await start(third)
    await send(mode, "perf4.l3", {"ok": 1})
    assert await asyncio.wait_for(t3, 5) == {"ok": 1}
    # another connection has its own budget
    pubsub.bind_connection()
    other = pubsub.subscribe("perf4.l4")
    t4 = await start(other)
    await send(mode, "perf4.l4", {"ok": 4})
    assert await asyncio.wait_for(t4, 5) == {"ok": 4}
    await drop(t2)
    for g in (third, other):
        await g.aclose()


@pytest.mark.asyncio
async def test_slow_subscriber_queue_stays_bounded_and_keeps_the_newest(mode, settings, hub_cleanup):
    settings.GRAPHQL_WS_QUEUE_SIZE = 3
    ch = "perf4.slow"
    gen = pubsub.subscribe(ch)
    first = await start(gen)
    await send(mode, ch, {"n": 0})
    assert await asyncio.wait_for(first, 5) == {"n": 0}
    for n in range(1, 11):  # consumer is not reading
        await send(mode, ch, {"n": n})
    qs = pubsub._hub.subs[ch] if mode == "redis" else pubsub._local_queues[ch]
    (q,) = qs
    await until(lambda: q.qsize() == 3 and q._queue[-1] == {"n": 10})
    assert [await gen.__anext__() for _ in range(3)] == [{"n": 8}, {"n": 9}, {"n": 10}]
    await gen.aclose()


@pytest.mark.asyncio
async def test_reader_reconnects_after_redis_drops_the_connection(hub_cleanup, settings):
    if not REDIS:
        pytest.skip("needs REDIS_URL")
    import redis.asyncio as aioredis

    settings.REDIS_URL = REDIS
    ch = "perf4.reconnect"
    gen = pubsub.subscribe(ch)
    task = await start(gen)
    async with aioredis.Redis.from_url(REDIS) as r:
        await r.client_kill_filter(_type="pubsub")
    for _ in range(100):  # retried with backoff until the message gets through
        await send("redis", ch, {"back": 1})
        done, _ = await asyncio.wait([task], timeout=0.2)
        if done:
            break
    assert task.result() == {"back": 1}
    await gen.aclose()


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_websocket_refuses_subscriptions_over_the_limit(customer, settings):
    from asgiref.testing import ApplicationCommunicator

    from apps.api.ws import websocket_app
    from tests.conftest import token_for

    class Socket:
        def __init__(self, proto):
            scope = {"type": "websocket", "path": "/graphql", "query_string": b"", "headers": [],
                     "subprotocols": [proto], "scheme": "ws", "server": ("test", 80), "client": ("127.0.0.1", 1)}
            self.app = ApplicationCommunicator(websocket_app, scope)

        async def open(self):
            await self.app.send_input({"type": "websocket.connect"})
            assert (await self.app.receive_output(5))["type"] == "websocket.accept"

        async def send(self, data):
            await self.app.send_input({"type": "websocket.receive", "text": json.dumps(data)})

        async def recv(self):
            out = await self.app.receive_output(5)
            assert out["type"] == "websocket.send", out
            return json.loads(out["text"])

        async def close(self):
            await self.app.send_input({"type": "websocket.disconnect", "code": 1000})
            await self.app.wait(5)

    settings.REDIS_URL = ""
    settings.GRAPHQL_WS_MAX_SUBSCRIPTIONS = 2
    token = await asyncio.to_thread(token_for, customer)
    for proto in ("graphql-ws", "graphql-transport-ws"):
        ws = Socket(proto)
        await ws.open()
        await ws.send({"type": "connection_init", "payload": {"authorization": f"Bearer {token}"}})
        assert (await ws.recv())["type"] == "connection_ack"
        start_type = "start" if proto == "graphql-ws" else "subscribe"
        query = 'subscription { orderStatusChanged(userId: "%s") { origin } }' % customer.pk
        for i in range(3):
            await ws.send({"id": str(i), "type": start_type, "payload": {"query": query}})
        reply = await ws.recv()
        assert reply["id"] == "2"
        assert "Too many" in str(reply["payload"])
        await ws.close()


@pytest.mark.asyncio
async def test_resubscribing_after_idle_does_not_collide_with_the_reader(hub_cleanup, settings, monkeypatch, caplog):
    """A command sent while redis-py's health check is due must not read the socket the reader reads."""
    if not REDIS:
        pytest.skip("needs REDIS_URL")
    import redis.asyncio as aioredis

    settings.REDIS_URL = REDIS
    orig = aioredis.Redis.from_url

    def short_health(url, **kw):
        if kw.get("health_check_interval"):
            kw["health_check_interval"] = 0.2
        return orig(url, **kw)

    monkeypatch.setattr(aioredis.Redis, "from_url", short_health)
    ch = "perf4.race"
    a = pubsub.subscribe(ch)
    ta = await start(a)
    await drop(ta)
    await until(lambda: not pubsub._hub.subs)
    await asyncio.sleep(0.5)  # the health check is now due
    b = pubsub.subscribe(ch)
    tb = await start(b)
    await send("redis", ch, {"after": 1})
    assert await asyncio.wait_for(tb, 5) == {"after": 1}
    assert "subscriber lost" not in caplog.text
    assert "command failed" not in caplog.text
    await b.aclose()


@pytest.mark.asyncio
async def test_reader_pings_an_idle_connection_and_keeps_delivering(hub_cleanup, settings, monkeypatch, caplog):
    if not REDIS:
        pytest.skip("needs REDIS_URL")
    settings.REDIS_URL = REDIS
    monkeypatch.setattr(pubsub._Hub, "PING_EVERY", 0.3)
    ch = "perf4.ping"
    gen = pubsub.subscribe(ch)
    task = await start(gen)
    await asyncio.sleep(2.5)  # several ping/pong rounds
    await send("redis", ch, {"alive": 1})
    assert await asyncio.wait_for(task, 5) == {"alive": 1}
    assert "subscriber lost" not in caplog.text
    await gen.aclose()
