"""API arXiv (Atom) : métadonnées par identifiants et recherche."""

from __future__ import annotations

import time
import xml.etree.ElementTree as ET
from datetime import datetime

from ai_rag.models import PaperMeta, PaperSource
from ai_rag.sources import http

BASE = "https://export.arxiv.org/api/query"
_PAUSE = 3.0  # arXiv demande ≤ 1 requête / 3 s
_NS = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}


def _parse(xml: str, source: PaperSource) -> list[PaperMeta]:
    root = ET.fromstring(xml)
    out: list[PaperMeta] = []
    for e in root.findall("a:entry", _NS):
        id_el, title_el = e.find("a:id", _NS), e.find("a:title", _NS)
        if id_el is None or title_el is None or "/abs/" not in (id_el.text or ""):
            continue  # entrée d'erreur arXiv
        pub = e.findtext("a:published", default="", namespaces=_NS)
        out.append(
            PaperMeta(
                arxiv_id=id_el.text,
                title=" ".join((title_el.text or "").split()),
                authors=[a.findtext("a:name", "", _NS) for a in e.findall("a:author", _NS)],
                abstract=" ".join(e.findtext("a:summary", "", _NS).split()),
                published=datetime.fromisoformat(pub.replace("Z", "+00:00")).date(),
                categories=[c.get("term", "") for c in e.findall("a:category", _NS)],
                source=source,
            )
        )
    return out


def fetch_by_ids(ids: list[str], source: PaperSource = "foundation") -> list[PaperMeta]:
    out: list[PaperMeta] = []
    for i in range(0, len(ids), 100):
        batch = ids[i : i + 100]
        if i:
            time.sleep(_PAUSE)
        r = http.get(
            BASE, params={"id_list": ",".join(batch), "max_results": len(batch)}, timeout=60
        )
        r.raise_for_status()
        out.extend(_parse(r.text, source))
    return out


def search(query: str, max_results: int = 5) -> list[PaperMeta]:
    r = http.get(
        BASE,
        params={"search_query": f"all:{query}", "sortBy": "relevance", "max_results": max_results},
        timeout=60,
    )
    r.raise_for_status()
    return _parse(r.text, "live")
