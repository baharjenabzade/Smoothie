"""How many API requests run at once, and how a request steps aside while it waits on the AI."""
import asyncio
from contextlib import asynccontextmanager
from contextvars import ContextVar


class _Slot:
    """One request's place under the limit."""

    def __init__(self, sem: asyncio.Semaphore):
        self.sem = sem
        self.held = False

    async def take(self) -> None:
        await self.sem.acquire()
        self.held = True

    def give_back(self) -> None:
        if self.held:
            self.held = False
            self.sem.release()


_current: ContextVar[_Slot | None] = ContextVar("api_slot", default=None)


class ApiConcurrencyLimit:
    """Admit at most `limit` API requests at once; the rest wait here, on the event loop, holding nothing.

    A request takes a DB connection in a sync dependency (one worker thread) and then needs a second worker
    thread for the route itself. Under a burst, every worker thread can end up waiting for a connection while
    every connection belongs to a request waiting for a thread, and the server stalls. With no more requests
    in flight than worker threads (anyio's default is 40, below every pool size in app.db), each admitted
    request always finds both."""

    def __init__(self, app, limit: int = 40):
        self.app = app
        self.limit = limit
        self.sem: asyncio.Semaphore | None = None

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/api/"):
            return await self.app(scope, receive, send)
        if self.sem is None:  # created lazily so it binds to the running event loop
            self.sem = asyncio.Semaphore(self.limit)
        slot = _Slot(self.sem)
        await slot.take()
        token = _current.set(slot)
        try:
            await self.app(scope, receive, send)
        finally:
            _current.reset(token)
            slot.give_back()


@asynccontextmanager
async def slot_released():
    """Let other requests in during a long wait on an outside service, then queue for a slot again.

    Only for waits that hold no DB connection: commit before calling. Without this, 40 answers being marked
    at once blocked the whole API for as long as the AI took."""
    slot = _current.get()
    if slot is None or not slot.held:
        yield
        return
    slot.give_back()
    try:
        yield
    finally:
        await slot.take()
