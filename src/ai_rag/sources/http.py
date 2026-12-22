"""Client HTTP commun : User-Agent générique, timeout, retries sur 429/5xx, throttle par hôte."""

from __future__ import annotations

import threading
import time
from typing import Any
from urllib.parse import urlsplit

import httpx

USER_AGENT = "ai-research-rag/1.0"
_RETRIES = 3
_BACKOFF = 2.0  # secondes, multiplié par le numéro de tentative
# Intervalle minimal entre deux requêtes vers un même site. arXiv demande ≤ 1 requête / 3 s,
# tous ses sous-domaines confondus (API, HTML, PDF).
_MIN_INTERVAL: dict[str, float] = {"arxiv.org": 3.0}
_last_call: dict[str, float] = {}
_lock = threading.Lock()


class SourceError(RuntimeError):
    pass


def _site(url: str) -> str:
    host = urlsplit(url).hostname or ""
    for site in _MIN_INTERVAL:
        if host == site or host.endswith("." + site):
            return site
    return host


def _throttle(url: str) -> None:
    site = _site(url)
    interval = _MIN_INTERVAL.get(site)
    if not interval:
        return
    with _lock:
        last = _last_call.get(site)
        if last is not None:
            wait = last + interval - time.monotonic()
            if wait > 0:
                time.sleep(wait)
        _last_call[site] = time.monotonic()


def get(
    url: str,
    params: dict[str, Any] | None = None,
    timeout: float = 30.0,
    retries: int = _RETRIES,
) -> httpx.Response:
    last: Exception | None = None
    for attempt in range(retries + 1):
        _throttle(url)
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
        if attempt < retries:
            time.sleep(_BACKOFF * (attempt + 1))
    raise SourceError(str(last))
