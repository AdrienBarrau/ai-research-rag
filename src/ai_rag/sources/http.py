"""Client HTTP commun : User-Agent générique, timeout, retries sur 429/5xx."""

from __future__ import annotations

import time
from typing import Any

import httpx

USER_AGENT = "ai-research-rag/1.0"
_RETRIES = 3
_BACKOFF = 2.0  # secondes, multiplié par le numéro de tentative


class SourceError(RuntimeError):
    pass


def get(url: str, params: dict[str, Any] | None = None, timeout: float = 30.0) -> httpx.Response:
    last: Exception | None = None
    for attempt in range(_RETRIES + 1):
        try:
            r = httpx.get(
                url,
                params=params,
                timeout=timeout,
                follow_redirects=True,
                headers={"User-Agent": USER_AGENT},
            )
        except httpx.TransportError as e:
            last = e
        else:
            if r.status_code != 429 and r.status_code < 500:
                return r
            last = SourceError(f"HTTP {r.status_code} sur {url}")
        if attempt < _RETRIES:
            time.sleep(_BACKOFF * (attempt + 1))
    raise SourceError(str(last))
