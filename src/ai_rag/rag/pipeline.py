"""Pipeline de recherche : planner → hybride → rerank → live → génération en streaming."""

from __future__ import annotations

import logging
from collections.abc import Callable, Iterator
from datetime import date
from typing import Any, Literal

from ai_rag.config import settings
from ai_rag.index.store import Store
from ai_rag.llm import LLMError
from ai_rag.models import ScoredChunk
from ai_rag.rag import answer, planner
from ai_rag.rag.live import live_search

log = logging.getLogger(__name__)

Mode = Literal["fast", "deep"]
MAX_PER_PAPER = 3


def _cap_per_paper(items: list[ScoredChunk], k: int) -> list[ScoredChunk]:
    out: list[ScoredChunk] = []
    per: dict[str, int] = {}
    for it in items:
        if per.get(it.chunk.arxiv_id, 0) >= MAX_PER_PAPER:
            continue
        per[it.chunk.arxiv_id] = per.get(it.chunk.arxiv_id, 0) + 1
        out.append(it)
        if len(out) == k:
            break
    return out


class ResearchPipeline:
    def __init__(
        self,
        store: Store,
        llm: Any,
        reranker: Any | None,
        dense: Any,
        sparse: Any,
        live_fn: Callable[..., list[ScoredChunk]] = live_search,
    ) -> None:
        self.store, self.llm, self.reranker = store, llm, reranker
        self.dense, self.sparse, self.live_fn = dense, sparse, live_fn

    def _search(self, queries: list[str], limit: int, **filters: Any) -> list[ScoredChunk]:
        return self.store.hybrid_search(
            self.dense.embed(queries), self.sparse.embed(queries), limit=limit, **filters
        )

    def retrieve(
        self,
        question: str,
        mode: Mode = "deep",
        since: date | None = None,
        domains: list[str] | None = None,
        arxiv_ids: list[str] | None = None,
        history: list[dict] | None = None,
    ) -> list[ScoredChunk]:
        if mode == "fast":
            q = planner.standalone_fallback(question, history)
            res = _cap_per_paper(
                self._search([q], 20, since=since, domains=domains, arxiv_ids=arxiv_ids), 6
            )
            return res or ([] if arxiv_ids else self.live_fn(q, k=4))

        plan = planner.plan(question, self.llm, history=history)
        since = since or plan.since
        domains = domains or plan.domains or None
        queries = list(dict.fromkeys([*plan.queries, question]))[:4]
        cands = self._search(
            queries, settings.rerank_candidates, since=since, domains=domains, arxiv_ids=arxiv_ids
        )
        rerank_q = plan.queries[0]
        if self.reranker is not None:
            cands = self.reranker.rerank(rerank_q, cands, top_k=len(cands))
        top = _cap_per_paper(cands, 8)

        weak = not top or (self.reranker is not None and top[0].score < settings.live_threshold)
        if weak and not arxiv_ids:
            live = self.live_fn(rerank_q, k=4)
            if live and self.reranker is not None:
                live = self.reranker.rerank(rerank_q, live, top_k=len(live))
            merged = sorted(top + live, key=lambda x: x.score, reverse=True)
            top = _cap_per_paper(merged, 8)
        return top

    def stream(
        self,
        question: str,
        mode: Mode = "deep",
        history: list[dict] | None = None,
        since: date | None = None,
        domains: list[str] | None = None,
    ) -> Iterator[dict]:
        try:
            sources = self.retrieve(
                question, mode=mode, since=since, domains=domains, history=history
            )
        except Exception:  # noqa: BLE001
            log.exception("Recherche impossible")
            yield {"type": "error", "message": "La recherche a échoué. Réessaie dans un instant."}
            return
        yield {
            "type": "sources",
            "items": [answer.source_dict(i, s) for i, s in enumerate(sources, 1)],
        }
        if not sources:
            yield {"type": "token", "text": answer.NO_SOURCES_MESSAGE}
            yield {"type": "done"}
            return
        try:
            for tok in self.llm.stream(answer.build_messages(question, sources, history)):
                yield {"type": "token", "text": tok}
        except LLMError as e:
            yield {"type": "error", "message": str(e)}
            return
        yield {"type": "done"}
