"""The only code that talks to Groq. Free plan only: a limit is reported, never paid around."""

import json
import logging
import time
from collections.abc import Iterator
from dataclasses import dataclass, field

import httpx

from ..config import Settings
from .guard import Outbound, is_checked

log = logging.getLogger(__name__)


class GroqError(Exception):
    """Something to tell the user, in plain words."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


@dataclass
class Call:
    id: str
    name: str
    arguments: str


@dataclass
class Result:
    text: str = ""
    calls: list[Call] = field(default_factory=list)


class Groq:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.settings = settings
        self.http = httpx.Client(
            base_url=settings.groq_url.rstrip("/"), timeout=httpx.Timeout(60, connect=10), transport=transport
        )

    @property
    def configured(self) -> bool:
        return bool(self.settings.groq_api_key.get_secret_value())

    def close(self) -> None:
        self.http.close()

    def _body(self, request: Outbound, model: str) -> dict:
        body = {
            "model": model,
            "messages": list(request.messages),
            "stream": True,
            "max_completion_tokens": self.settings.ai_max_output_tokens,
            "temperature": 0.3,
            "reasoning_effort": "low",
            "include_reasoning": False,
        }
        if request.tools:
            body["tools"] = list(request.tools)
            body["tool_choice"] = (
                {"type": "function", "function": {"name": request.force_tool}} if request.force_tool else "auto"
            )
        return body

    def stream(self, request: Outbound) -> Iterator[str | Result]:
        """Pieces of the answer as they arrive, then one Result."""
        if not is_checked(request):
            raise TypeError("Requests to Groq must go through guard.outbound()")
        if not self.configured:
            raise GroqError("ai_off", "The AI is not set up on this server.")
        models = dict.fromkeys([self.settings.groq_model, self.settings.groq_fallback_model])
        headers = {"Authorization": f"Bearer {self.settings.groq_api_key.get_secret_value()}"}
        retry_after = None
        for model in filter(None, models):
            started = time.monotonic()
            try:
                with self.http.stream(
                    "POST", "/chat/completions", json=self._body(request, model), headers=headers
                ) as response:
                    # 413 is Groq's answer to a request over the per-minute token limit.
                    if response.status_code in (413, 429):
                        retry_after = response.headers.get("retry-after") or retry_after
                        log.warning("groq %s: rate limited (%s)", model, response.status_code)
                        continue
                    if response.status_code >= 400:
                        log.error("groq %s: HTTP %s", model, response.status_code)
                        if response.status_code in (401, 403):
                            raise GroqError("ai_key", "Groq did not accept the server's key.")
                        raise GroqError("ai_failed", "The AI could not answer. Try again.")
                    result = yield from self._read(response)
                    log.info("groq %s: answered in %.1fs", model, time.monotonic() - started)
                    yield result
                    return
            except (httpx.HTTPError, ValueError):
                log.exception("groq unreachable")
                raise GroqError("ai_unreachable", "The AI service could not be reached. Try again.") from None
        soon = retry_after and retry_after.isdigit() and int(retry_after) < 3600
        wait = f" Try again in about {retry_after} seconds." if soon else " Try again later."
        raise GroqError("ai_rate_limited", "The free AI limit is reached." + wait)

    def _read(self, response: httpx.Response) -> Iterator[str]:
        result, calls = Result(), {}
        for line in response.iter_lines():
            if not line.startswith("data:"):
                continue
            data = line[5:].strip()
            if data == "[DONE]":
                break
            chunk = json.loads(data)
            if chunk.get("error"):
                log.error("groq stream error")
                raise GroqError("ai_failed", "The AI could not answer. Try again.")
            for choice in chunk.get("choices") or []:
                delta = choice.get("delta") or {}
                if delta.get("content"):
                    result.text += delta["content"]
                    yield delta["content"]
                for part in delta.get("tool_calls") or []:
                    call = calls.setdefault(part.get("index", 0), Call("", "", ""))
                    function = part.get("function") or {}
                    call.id = part.get("id") or call.id
                    call.name = function.get("name") or call.name
                    call.arguments += function.get("arguments") or ""
        result.calls = [calls[i] for i in sorted(calls)]
        return result
