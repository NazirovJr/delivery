"""Websocket endpoint for subscriptions.

The Enatega apps use the legacy subscriptions-transport-ws protocol
(subprotocol "graphql-ws"); newer clients may use graphql-transport-ws. Both are
accepted. The token comes in connectionParams.authorization.
"""
import asyncio
from contextlib import suppress

from ariadne.asgi import GraphQL
from ariadne.asgi.handlers import GraphQLTransportWSHandler, GraphQLWSHandler
from graphql import GraphQLError

from . import pubsub
from .auth import Ctx, claims_still_valid, user_from_authorization
from .dbasync import db_async
from .schema import schema


@db_async
def _auth(params):
    params = params or {}
    value = params.get("authorization") or params.get("Authorization") or params.get("token")
    return user_from_authorization(value)


async def on_connect(websocket, params):
    pubsub.bind_connection()
    user, claims = await _auth(params)
    websocket.scope["dastras_ctx"] = Ctx(user=user, claims=claims)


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
    async def observe_async_results(self, websocket, results_producer, operation_id, client_context):
        await super().observe_async_results(websocket, _Checked(results_producer, websocket), operation_id, client_context)


class _Both(GraphQLWSHandler):
    """Pick the protocol from the subprotocol the client asks for.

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
        return await super().handle(scope, receive, send)


websocket_app = GraphQL(
    schema,
    context_value=context_value,
    websocket_handler=_Both(on_connect=on_connect),
)
