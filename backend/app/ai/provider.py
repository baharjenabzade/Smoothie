"""LLM provider abstraction. Routes and services depend on `LLMProvider`, never on a vendor SDK."""
import asyncio
from typing import Protocol, TypeVar

from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.core.slots import slot_released

T = TypeVar("T", bound=BaseModel)


class AIError(Exception):
    """Raised when the provider is unavailable or returns unusable output."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class LLMProvider(Protocol):
    name: str
    model: str

    async def generate(self, *, system: str, prompt: str, schema: type[T], temperature: float = 0.3,
                       audio: tuple[bytes, str] | None = None,
                       audio_parts: list[tuple[str, bytes, str]] | None = None,
                       timeout_seconds: int | None = None, model: str | None = None, seed: int | None = None,
                       used: list[str] | None = None) -> T: ...


class GeminiProvider:
    name = "gemini"

    def __init__(self, api_key: str, model: str, timeout_seconds: int):
        from google import genai
        from google.genai import types

        self._types = types
        self.model = model
        self._client = genai.Client(
            api_key=api_key, http_options=types.HttpOptions(timeout=timeout_seconds * 1000)
        )

    async def generate(self, *, system: str, prompt: str, schema: type[T], temperature: float = 0.3,
                       audio: tuple[bytes, str] | None = None,
                       audio_parts: list[tuple[str, bytes, str]] | None = None,
                       timeout_seconds: int | None = None, model: str | None = None, seed: int | None = None,
                       used: list[str] | None = None) -> T:
        if model and model != self.model:
            # a better model for this task; fall back to the default one if it is out of quota or unavailable
            try:
                out = await self._generate(system, prompt, schema, temperature, audio, audio_parts, timeout_seconds, model, seed)
                if used is not None:  # tells the caller which model really answered
                    used.append(model)
                return out
            except AIError as exc:
                if exc.code not in ("ai_quota", "ai_unavailable"):  # not timeouts: the learner would wait twice
                    raise
        out = await self._generate(system, prompt, schema, temperature, audio, audio_parts, timeout_seconds, self.model, seed)
        if used is not None:
            used.append(self.model)
        return out

    async def _generate(self, system, prompt, schema, temperature, audio, audio_parts, timeout_seconds, use_model, seed=None):
        types = self._types
        if audio_parts:  # several labelled recordings in order (a whole mock test)
            contents: list | str = []
            for label, data, mime in audio_parts:
                contents += [label, types.Part.from_bytes(data=data, mime_type=mime)]
            contents.append(prompt)
        else:
            contents = [types.Part.from_bytes(data=audio[0], mime_type=audio[1]), prompt] if audio else prompt
        config = types.GenerateContentConfig(
            system_instruction=system,
            response_mime_type="application/json",
            response_schema=schema,
            temperature=temperature,
            seed=seed,
            http_options=types.HttpOptions(timeout=timeout_seconds * 1000) if timeout_seconds else None,
        )
        try:
            # Gemini answers "503 UNAVAILABLE" in short demand spikes: two quick retries usually get through
            async with slot_released():  # other learners' requests run while this one waits
                for attempt in range(3):
                    try:
                        resp = await self._client.aio.models.generate_content(model=use_model, contents=contents, config=config)
                        break
                    except Exception as exc:
                        if attempt == 2 or not ("503" in str(exc) or "unavailable" in str(exc).lower()):
                            raise
                        await asyncio.sleep(1.5 * (attempt + 1))
        except Exception as exc:  # network, auth, quota, timeout
            msg = str(exc).lower()
            if "api key" in msg or "permission" in msg or "401" in msg or "403" in msg:
                raise AIError("ai_auth", "The AI provider rejected the server's API key.") from exc
            if "429" in msg or "quota" in msg or "exhausted" in msg:
                raise AIError("ai_quota", "The AI provider's usage limit was reached. Try again later.") from exc
            if "timeout" in msg or "timed out" in msg:
                raise AIError("ai_timeout", "The AI provider took too long to respond. Try again.") from exc
            raise AIError("ai_unavailable", "The AI provider is unavailable right now. Try again.") from exc

        text = getattr(resp, "text", None)
        if not text:
            raise AIError("ai_empty", "The AI provider returned an empty response. Try again.")
        try:
            return schema.model_validate_json(text)
        except ValidationError as exc:
            raise AIError("ai_malformed", "The AI response was incomplete. Try again.") from exc


class NotConfiguredProvider:
    name = "none"
    model = "none"

    async def generate(self, **_):
        raise AIError(
            "ai_not_configured",
            "AI feedback isn't set up on this server yet. Add GEMINI_API_KEY to backend/.env and restart.",
        )


_provider: LLMProvider | None = None


def get_provider() -> LLMProvider:
    """FastAPI dependency. Tests override this with a fake provider."""
    global _provider
    if _provider is None:
        s = get_settings()
        if s.llm_provider == "gemini" and s.gemini_api_key:
            _provider = GeminiProvider(s.gemini_api_key, s.gemini_model, s.llm_timeout_seconds)
        else:
            _provider = NotConfiguredProvider()
    return _provider
