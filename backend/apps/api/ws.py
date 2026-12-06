"""Websocket endpoint for subscriptions.

The Enatega apps use the legacy subscriptions-transport-ws protocol
(subprotocol "graphql-ws"); newer clients may use graphql-transport-ws. Both are
accepted. The token comes in connectionParams.authorization.
"""
import asyncio
from contextlib import suppress

from ariadne.asgi import GraphQL
from ariadne.asgi.handlers import GraphQLTransportWSHandler, GraphQLWSHandler
from asgiref.sync import sync_to_async
from django.conf import settings

from .auth import Ctx, claims_still_valid, user_from_authorization
from .schema import schema


@sync_to_async
def _auth(params):
    params = params or {}
    value = params.get("authorization") or params.get("Authorization") or params.get("token")
    return user_from_authorization(value)


REVOKED_CLOSE_CODE = 4401  # clients see a dropped link and reconnect with the stored token


async def _close_when_revoked(websocket, claims):
    """Open sockets outlive the connect-time check: re-check the token every N seconds."""
    check = sync_to_async(claims_still_valid)
    while True:
        await asyncio.sleep(settings.WS_REVALIDATE_SECONDS)
        if not await check(claims):
            with suppress(Exception):
                await websocket.close(code=REVOKED_CLOSE_CODE)
            return


async def on_connect(websocket, params):
    user, claims = await _auth(params)
    websocket.scope["dastras_ctx"] = Ctx(user=user, claims=claims)
    if user is not None:
        websocket.scope["dastras_watch"] = asyncio.create_task(_close_when_revoked(websocket, claims))


async def on_disconnect(websocket):
    task = websocket.scope.pop("dastras_watch", None)
    if task is not None:
        task.cancel()


def context_value(request, data=None):
    return request.scope.get("dastras_ctx") or Ctx()


class _Both(GraphQLWSHandler):
    """Pick the protocol from the subprotocol the client asks for.

    Also fixes stopping a legacy-protocol subscription: Ariadne closes the
    result generator while its reader task is still awaiting it, which raises
    "aclose(): asynchronous generator is already running". We cancel the
    reader task first, as Ariadne's graphql-transport-ws handler does.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.transport = GraphQLTransportWSHandler(*args, **kwargs)
        self._readers = {}

    async def observe_async_results(self, websocket, results, operation_id):
        self._readers[id(results)] = asyncio.current_task()
        try:
            await super().observe_async_results(websocket, results, operation_id)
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
    websocket_handler=_Both(on_connect=on_connect, on_disconnect=on_disconnect),
)
