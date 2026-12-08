"""Run sync DB code from async resolvers without serialising it into one thread."""
from asgiref.sync import sync_to_async
from django.db import close_old_connections


class db_async:
    """Decorator: awaitable that runs fn in a pool thread (thread_sensitive=False).

    Pool threads keep their own connections, so each call drops the expired or
    broken ones before and after, as the request cycle does. `.func` is the raw function.
    """

    def __init__(self, func):
        self.func = func
        self._run = sync_to_async(self._call, thread_sensitive=False)

    def _call(self, *args, **kwargs):
        close_old_connections()
        try:
            return self.func(*args, **kwargs)
        finally:
            close_old_connections()

    async def __call__(self, *args, **kwargs):
        return await self._run(*args, **kwargs)
