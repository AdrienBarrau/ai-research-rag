"""Hugging Face Daily Papers : sélection communautaire quotidienne avec votes."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from ai_rag.models import PaperMeta, PaperSource
from ai_rag.sources import http

BASE = "https://huggingface.co/api"


def _to_meta(item: dict[str, Any], source: PaperSource) -> PaperMeta | None:
    p = item.get("paper") or item
    pid = p.get("id")
    if not pid:
        return None
    published = p.get("publishedAt") or item.get("publishedAt")
    try:
        pub = datetime.fromisoformat(published.replace("Z", "+00:00")).date()
    except (AttributeError, ValueError):
        pub = date.today()
    try:
        return PaperMeta(
            arxiv_id=pid,
            title=" ".join((p.get("title") or item.get("title") or "").split()),
            authors=[a.get("name", "") for a in p.get("authors", []) if a.get("name")],
            abstract=" ".join((p.get("summary") or item.get("summary") or "").split()),
            published=pub,
            upvotes=p.get("upvotes"),
            source=source,
        )
    except ValueError:
        return None


def fetch_day(day: date, limit: int = 100) -> list[PaperMeta]:
    r = http.get(f"{BASE}/daily_papers", params={"date": day.isoformat(), "limit": limit})
    r.raise_for_status()
    papers = [m for it in r.json() if (m := _to_meta(it, "daily"))]
    papers.sort(key=lambda p: p.upvotes or 0, reverse=True)
    return papers


def search(query: str, limit: int = 5, timeout: float = 30.0, retries: int = 3) -> list[PaperMeta]:
    r = http.get(
        f"{BASE}/papers/search",
        params={"q": query, "limit": limit},
        timeout=timeout,
        retries=retries,
    )
    r.raise_for_status()
    return [m for it in r.json()[:limit] if (m := _to_meta(it, "live"))]
