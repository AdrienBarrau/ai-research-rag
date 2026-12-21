"""OpenAlex : papiers arXiv les plus cités pour une requête (gratuit, sans clé)."""

from __future__ import annotations

from typing import Any

from ai_rag.models import canonical_id
from ai_rag.sources import http

BASE = "https://api.openalex.org/works"


def _arxiv_id(work: dict[str, Any]) -> str | None:
    candidates = [(work.get("ids") or {}).get("arxiv")]
    candidates += [loc.get("landing_page_url") for loc in work.get("locations") or []]
    for url in candidates:
        if url and "arxiv.org" in url:
            try:
                return canonical_id(url)
            except ValueError:
                continue
    return None


def top_cited(query: str, n: int, since_year: int = 2012) -> list[tuple[str, int]]:
    """[(arxiv_id, citations)] triés par citations décroissantes, sans doublon."""
    out: list[tuple[str, int]] = []
    seen: set[str] = set()
    page = 1
    while len(out) < n and page <= 10:
        r = http.get(
            BASE,
            params={
                "filter": f"title_and_abstract.search:{query.replace(',', ' ')},"
                f"publication_year:>{since_year - 1},indexed_in:arxiv",
                "sort": "cited_by_count:desc",
                "per_page": min(100, max(n, 25)),
                "page": page,
                "select": "title,cited_by_count,ids,locations",
            },
        )
        r.raise_for_status()
        results = r.json().get("results", [])
        if not results:
            break
        for w in results:
            aid = _arxiv_id(w)
            if aid and aid not in seen:
                seen.add(aid)
                out.append((aid, int(w.get("cited_by_count") or 0)))
        page += 1
    out.sort(key=lambda t: t[1], reverse=True)
    return out[:n]
