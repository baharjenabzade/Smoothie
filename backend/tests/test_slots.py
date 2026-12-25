"""A request waiting on the AI must not keep one of the API's slots."""
import asyncio
from types import SimpleNamespace

import pytest
from pydantic import BaseModel

from app.ai.provider import GeminiProvider
from app.core.slots import ApiConcurrencyLimit


class Out(BaseModel):
    ok: bool


def gemini(answer):
    """The real provider, with only Google's client replaced."""
    from google.genai import types
    g = GeminiProvider.__new__(GeminiProvider)
    g._types, g.model = types, "m"
    g._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=answer)))
    return g


def run(scenario, answer):
    async def main():
        started, finish = asyncio.Event(), asyncio.Event()

        async def generate_content(**_):
            started.set()
            await finish.wait()
            return answer()

        async def app(scope, receive, send):
            if scope["path"] == "/api/mark":
                await gemini(generate_content).generate(system="s", prompt="p", schema=Out)

        limit = ApiConcurrencyLimit(app, limit=1)
        call = lambda path: asyncio.create_task(limit({"type": "http", "path": path}, None, None))
        marking = call("/api/mark")
        await asyncio.wait_for(started.wait(), 5)
        await asyncio.wait_for(call("/api/me"), 5)  # the only slot is free while the AI works
        await scenario(marking, finish)
        assert limit.sem._value == 1  # neither lost nor handed back twice
    asyncio.run(main())


def test_ai_wait_frees_the_slot():
    async def answered(marking, finish):
        finish.set()
        await asyncio.wait_for(marking, 5)
    run(answered, lambda: SimpleNamespace(text='{"ok": true}'))


def test_slot_count_survives_ai_errors_and_disconnects():
    def quota():
        raise RuntimeError("429 quota")

    async def failed(marking, finish):
        finish.set()
        with pytest.raises(Exception, match="usage limit"):
            await asyncio.wait_for(marking, 5)
    run(failed, quota)

    async def gone(marking, _):
        marking.cancel()
        with pytest.raises(asyncio.CancelledError):
            await marking
    run(gone, quota)
