"""APP-11: the graphql-transport-ws protocol (the `graphql-ws` npm package) next to the deprecated legacy one."""
import asyncio
import json

import pytest
import pytest_asyncio
from asgiref.testing import ApplicationCommunicator

from apps.accounts.models import User
from apps.api import pubsub
from apps.api.auth import drop_session_state
from apps.api.ws import websocket_app

from .conftest import token_for


class Socket:
    def __init__(self, proto="graphql-transport-ws"):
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
        if out["type"] == "websocket.close":
            return {"closed": out.get("code")}
        assert out["type"] == "websocket.send", out
        return json.loads(out["text"])

    async def init(self, payload):
        await self.open()
        await self.send({"type": "connection_init", "payload": payload})
        return await self.recv()


@pytest_asyncio.fixture
async def hub_cleanup(settings):
    settings.REDIS_URL = ""
    pubsub._connection.set(None)
    yield
    await pubsub.close_hub()


def query(user):
    return 'subscription { orderStatusChanged(userId: "%s") { origin } }' % user.pk


def revoke(user):
    User.objects.filter(pk=user.pk).update(token_version=user.token_version + 1)
    drop_session_state(user.pk)


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_a_good_token_is_acknowledged_and_events_arrive(customer, hub_cleanup):
    token = await asyncio.to_thread(token_for, customer)
    ws = Socket()
    assert (await ws.init({"authorization": f"Bearer {token}", "accept-language": "tg"}))["type"] == "connection_ack"
    await ws.send({"id": "1", "type": "subscribe", "payload": {"query": query(customer)}})
    await asyncio.sleep(0.2)
    pubsub.publish(pubsub.ch_user_orders(customer.pk), {"order": 0, "origin": "t"})
    msg = await ws.recv()
    assert msg["type"] == "next" and msg["id"] == "1"
    assert msg["payload"]["data"]["orderStatusChanged"]["origin"] == "t"


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_a_bad_token_closes_with_4403(customer, hub_cleanup):
    assert await Socket().init({"authorization": "Bearer not-a-token"}) == {"closed": 4403}


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_a_revoked_token_is_refused_at_connect(customer, hub_cleanup):
    token = await asyncio.to_thread(token_for, customer)
    await asyncio.to_thread(revoke, customer)
    assert await Socket().init({"authorization": f"Bearer {token}"}) == {"closed": 4403}


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_subscribing_before_the_ack_closes_with_4401(customer, hub_cleanup):
    ws = Socket()
    await ws.open()
    await ws.send({"id": "1", "type": "subscribe", "payload": {"query": query(customer)}})
    assert await ws.recv() == {"closed": 4401}


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_an_event_after_revocation_ends_the_subscription_with_unauthenticated(customer, hub_cleanup):
    token = await asyncio.to_thread(token_for, customer)
    ws = Socket()
    assert (await ws.init({"authorization": f"Bearer {token}"}))["type"] == "connection_ack"
    await ws.send({"id": "1", "type": "subscribe", "payload": {"query": query(customer)}})
    await asyncio.sleep(0.2)
    await asyncio.to_thread(revoke, customer)
    pubsub.publish(pubsub.ch_user_orders(customer.pk), {"order": 0, "origin": "t"})
    # Ariadne reports a failed stream as a `next` with errors, then `complete`
    msg = await ws.recv()
    assert msg["type"] == "next" and msg["id"] == "1"
    assert msg["payload"]["errors"][0]["extensions"]["code"] == "UNAUTHENTICATED"
    assert await ws.recv() == {"type": "complete", "id": "1"}


@pytest.mark.django_db(transaction=True)
@pytest.mark.asyncio
async def test_the_legacy_protocol_still_works_and_stays_lenient(customer, hub_cleanup):
    token = await asyncio.to_thread(token_for, customer)
    assert (await Socket("graphql-ws").init({"authorization": f"Bearer {token}"}))["type"] == "connection_ack"
    assert (await Socket("graphql-ws").init({"authorization": "Bearer nope"}))["type"] == "connection_ack"
