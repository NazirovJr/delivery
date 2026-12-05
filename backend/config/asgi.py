"""ASGI entry point: Django for HTTP, Ariadne websocket handler for /graphql subscriptions.

Run with: uvicorn config.asgi:application --host 0.0.0.0 --port 8000
"""
import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django_app = get_asgi_application()

from apps.api.ws import websocket_app  # noqa: E402  (needs Django set up)


async def application(scope, receive, send):
    if scope["type"] == "websocket":
        await websocket_app(scope, receive, send)
    else:
        await django_app(scope, receive, send)
