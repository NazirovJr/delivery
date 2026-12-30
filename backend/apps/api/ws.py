"""Websocket endpoint for subscriptions.

Current protocol: graphql-transport-ws (the `graphql-ws` npm package). The legacy subscriptions-transport-ws
protocol (subprotocol "graphql-ws") is DEPRECATED: it is still served only for app builds installed before
APP-11 and will be removed once they are gone (planned: two release cycles after the migrated apps ship).

The token comes in connection_init payload `authorization` (or `Authorization` / `token`). Over graphql-transport-ws
a token that is sent but not valid closes the socket with 4403; subscribing before the ack closes it with 4401.
Legacy keeps the old behaviour: an invalid token connects as anonymous.

Both protocols accept subscriptions only (`limits.subscription_parser`); queries and mutations go over HTTP.
"""
import asyncio
import logging
from contextlib import suppress

from ariadne.asgi import GraphQL
from ariadne.asgi.handlers import GraphQLTransportWSHandler, GraphQLWSHandler
from graphql import GraphQLError

from . import limits, pubsub
from .auth import Ctx, claims_still_valid, user_from_authorization
from .dbasync import db_async
from .schema import schema
from .views import language_from

log = logging.getLogger(__name__)


@db_async
def _auth(params):
    params = params or {}
    value = params.get("authorization") or params.get("Authorization") or params.get("token")
    return user_from_authorization(value)


class _Refused(Exception):
    """A token was sent but is not valid (graphql-transport-ws closes with 4403)."""


def _credentials(params):
    params = params or {}
    return params.get("authorization") or params.get("Authorization") or params.get("token")


async def _connect(websocket, params, strict):
    pubsub.bind_connection()
    params = params or {}
    user, claims = await _auth(params)
    if strict and user is None and _credentials(params):
        raise _Refused
    language = language_from(params.get("x-app-language"), params.get("X-App-Language"),
                             params.get("accept-language"), params.get("Accept-Language"))
    websocket.scope["dastras_ctx"] = Ctx(user=user, claims=claims, language=language)


async def on_connect(websocket, params):
    if "dastras_ctx" not in websocket.scope:  # graphql-transport-ws has already done it
        await _connect(websocket, params, strict=False)


def context_value(request, data=None):
    return request.scope.get("dastras_ctx") or Ctx()


_still_valid = db_async(claims_still_valid)


class _Checked:
    """Wraps a subscription's results: before each event goes out, the connection's token is checked again
    (not expired, user active, token_version unchanged). If it fails the event is dropped and the
    subscription ends with an UNAUTHENTICATED error."""

    def __init__(self, results, websocket):
        self.results = results
        self.scope = websocket.scope

    def __aiter__(self):
        return self

    async def __anext__(self):
        result = await self.results.__anext__()
        ctx = self.scope.get("dastras_ctx")
        if ctx is not None and not await _still_valid(ctx.claims):
            await self.results.aclose()
            raise GraphQLError("Session expired", extensions={"code": "UNAUTHENTICATED"})
        return result

    async def aclose(self):
        await self.results.aclose()


class _Transport(GraphQLTransportWSHandler):
    async def handle_websocket_connection_init_message(self, websocket, message, client_context):
        if not client_context.connection_init_received:
            try:
                await _connect(websocket, message.get("payload"), strict=True)
            except _Refused:
                await websocket.close(code=4403)
                return
        await super().handle_websocket_connection_init_message(websocket, message, client_context)

    async def observe_async_results(self, websocket, results_producer, operation_id, client_context):
        await super().observe_async_results(websocket, _Checked(results_producer, websocket), operation_id, client_context)


class _Both(GraphQLWSHandler):
    """Pick the protocol from the subprotocol the client asks for. The legacy one is deprecated (see the top).

    Also fixes stopping a legacy-protocol subscription: Ariadne closes the
    result generator while its reader task is still awaiting it, which raises
    "aclose(): asynchronous generator is already running". We cancel the
    reader task first, as Ariadne's graphql-transport-ws handler does.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.transport = _Transport(*args, **kwargs)
        self._readers = {}

    async def observe_async_results(self, websocket, results, operation_id):
        self._readers[id(results)] = asyncio.current_task()
        try:
            await super().observe_async_results(websocket, _Checked(results, websocket), operation_id)
        finally:
            self._readers.pop(id(results), None)

    async def stop_websocket_operation(self, websocket, operation):
        reader = self._readers.pop(id(operation.generator), None)
        if reader is not None and reader is not asyncio.current_task():
            reader.cancel()
            with suppress(asyncio.CancelledError, Exception):
                await reader
        with suppress(RuntimeError):
            await super().stop_websocket_operation(websocket, operation)

    def configure(self, *args, **kwargs):
        super().configure(*args, **kwargs)
        self.transport.configure(*args, **kwargs)

    async def handle(self, scope, receive, send):
        if "graphql-transport-ws" in scope.get("subprotocols", []):
            return await self.transport.handle(scope, receive, send)
        log.info("Deprecated websocket protocol (subscriptions-transport-ws): an old app build is connected")
        return await super().handle(scope, receive, send)


websocket_app = GraphQL(
    schema,
    context_value=context_value,
    query_parser=limits.subscription_parser,
    websocket_handler=_Both(on_connect=on_connect),
)
