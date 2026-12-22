"""Wrapper Groq : complétion, JSON, streaming — erreurs lisibles, blocs <think> retirés."""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Iterator
from functools import lru_cache
from typing import Any

from ai_rag.config import settings

_THINK_RE = re.compile(r"<think>.*?</think>", re.DOTALL)
log = logging.getLogger(__name__)


class LLMError(RuntimeError):
    """Erreur du modèle, au message lisible par l'utilisateur (aucun détail interne)."""

    def __init__(self, message: str, rate_limited: bool = False) -> None:
        super().__init__(message)
        self.rate_limited = rate_limited


def strip_think(parts: Iterator[str]) -> Iterator[str]:
    """Retire les blocs <think>…</think> d'un flux, même coupés entre deux morceaux."""
    buf = ""
    inside = False
    for part in parts:
        buf += part
        while True:
            if inside:
                end = buf.find("</think>")
                if end == -1:
                    buf = buf[-8:]  # garde de quoi détecter la balise fermante
                    break
                buf, inside = buf[end + 8 :], False
            else:
                start = buf.find("<think>")
                if start != -1:
                    if start:
                        yield buf[:start]
                    buf, inside = buf[start + 7 :], True
                    continue
                # émet tout sauf un éventuel début de balise en fin de tampon
                keep = 0
                for k in range(1, 7):
                    if buf.endswith("<think>"[:k]):
                        keep = k
                if len(buf) > keep:
                    yield buf[: len(buf) - keep]
                    buf = buf[len(buf) - keep :]
                break
    if buf and not inside:
        yield buf


def _translate(e: Exception) -> LLMError:
    name = type(e).__name__
    if name == "RateLimitError" or "429" in str(e):
        return LLMError(
            "Le modèle est très sollicité (limite de débit). Réessaie dans une minute.",
            rate_limited=True,
        )
    if name in {"AuthenticationError", "PermissionDeniedError"}:
        return LLMError("Clé API Groq invalide ou manquante.")
    log.warning("Erreur du modèle de langage : %r", e)
    return LLMError("Le modèle de langage n'a pas pu répondre. Réessaie dans un instant.")


class LLM:
    def __init__(self, client: Any | None = None) -> None:
        if client is None:
            if not settings.groq_api_key:
                raise LLMError("GROQ_API_KEY manquante.")
            from groq import Groq

            client = Groq(api_key=settings.groq_api_key, max_retries=2)
        self.client = client

    def complete(
        self, messages: list[dict], model: str | None = None, max_tokens: int = 1200
    ) -> str:
        try:
            r = self.client.chat.completions.create(
                model=model or settings.llm_model,
                messages=messages,
                max_tokens=max_tokens,
                temperature=0.2,
            )
        except Exception as e:
            raise _translate(e) from e
        return _THINK_RE.sub("", r.choices[0].message.content or "").strip()

    def complete_json(
        self, messages: list[dict], model: str | None = None, max_tokens: int = 4000
    ) -> dict:
        last: Exception | None = None
        for _ in range(2):
            try:
                r = self.client.chat.completions.create(
                    model=model or settings.llm_model,
                    messages=messages,
                    max_tokens=max_tokens,
                    temperature=0.1,
                    response_format={"type": "json_object"},
                )
                text = _THINK_RE.sub("", r.choices[0].message.content or "").strip()
                return json.loads(text)
            except json.JSONDecodeError as e:
                last = e
            except Exception as e:
                raise _translate(e) from e
        log.warning("Réponse JSON invalide : %s", last)
        raise LLMError("Le modèle a renvoyé une réponse illisible. Réessaie.")

    def stream(
        self, messages: list[dict], model: str | None = None, max_tokens: int = 1500
    ) -> Iterator[str]:
        try:
            resp = self.client.chat.completions.create(
                model=model or settings.llm_model,
                messages=messages,
                max_tokens=max_tokens,
                temperature=0.2,
                stream=True,
            )

            def deltas() -> Iterator[str]:
                for ev in resp:
                    if ev.choices and (d := ev.choices[0].delta.content):
                        yield d

            yield from strip_think(deltas())
        except LLMError:
            raise
        except Exception as e:
            raise _translate(e) from e


@lru_cache(maxsize=1)
def get_llm() -> LLM:
    return LLM()
