"""Recherche live hors base : résumés via HF Papers puis arXiv (aucun téléchargement de PDF)."""

from __future__ import annotations

import logging
import uuid

from ai_rag.models import Chunk, PaperMeta, ScoredChunk
from ai_rag.sources import arxiv_api, hf_daily

log = logging.getLogger(__name__)

# La recherche live se fait pendant que l'utilisateur attend : un essai, court, sans retry.
LIVE_TIMEOUT = 8.0


def to_scored(p: PaperMeta) -> ScoredChunk:
    chunk = Chunk(
        id=str(uuid.uuid5(uuid.NAMESPACE_URL, f"live|{p.arxiv_id}")),
        arxiv_id=p.arxiv_id,
        section_idx=0,
        chunk_idx=0,
        section="Abstract",
        text=p.abstract,
        embed_text=f"{p.title} — Abstract\n{p.abstract}",
    )
    return ScoredChunk(chunk=chunk, paper=p, score=0.0, live=True)


def live_search(query: str, k: int = 4) -> list[ScoredChunk]:
    papers: list[PaperMeta] = []
    try:
        papers = hf_daily.search(query, limit=k, timeout=LIVE_TIMEOUT, retries=0)
    except Exception as e:  # noqa: BLE001
        log.warning("Recherche HF Papers impossible : %s", e)
    if not papers:
        try:
            papers = arxiv_api.search(query, max_results=k, timeout=LIVE_TIMEOUT, retries=0)
        except Exception as e:  # noqa: BLE001
            log.warning("Recherche arXiv impossible : %s", e)
    return [to_scored(p) for p in papers if p.abstract]
