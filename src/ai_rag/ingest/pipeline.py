"""Indexation d'une liste de papiers : résumé pour tous, texte intégral pour une sélection."""

from __future__ import annotations

import logging
from collections.abc import Callable
from dataclasses import dataclass, field

from ai_rag.extraction import chunker
from ai_rag.index.store import Store
from ai_rag.models import PaperMeta, Section

log = logging.getLogger(__name__)


@dataclass
class IngestReport:
    job: str = ""
    attempted: int = 0
    indexed: int = 0
    skipped: int = 0
    chunks: int = 0
    failed: list[tuple[str, str]] = field(default_factory=list)

    @property
    def failure_rate(self) -> float:
        return len(self.failed) / self.attempted if self.attempted else 0.0

    def merge(self, other: IngestReport) -> IngestReport:
        self.attempted += other.attempted
        self.indexed += other.indexed
        self.skipped += other.skipped
        self.chunks += other.chunks
        self.failed += other.failed
        return self

    def to_markdown(self) -> str:
        lines = [
            f"## Ingestion `{self.job}`",
            "",
            "| tentés | indexés | déjà en base | chunks | échecs | taux d'échec |",
            "|---|---|---|---|---|---|",
            f"| {self.attempted} | {self.indexed} | {self.skipped} | {self.chunks} "
            f"| {len(self.failed)} | {self.failure_rate:.0%} |",
        ]
        if self.failed:
            lines += ["", "### Échecs", ""]
            lines += [f"- `{pid}` : {err[:200]}" for pid, err in self.failed[:50]]
        return "\n".join(lines) + "\n"


def ingest_papers(
    papers: list[PaperMeta],
    fulltext_ids: set[str],
    store: Store,
    dense=None,
    sparse=None,
    extract_fn: Callable[[PaperMeta], list[Section]] | None = None,
    job: str = "",
) -> IngestReport:
    if dense is None or sparse is None:
        from ai_rag.index.embedding import get_dense, get_sparse

        dense, sparse = dense or get_dense(), sparse or get_sparse()
    if extract_fn is None:
        from ai_rag.extraction import extract as extract_fn

    rep = IngestReport(job=job)
    seen: set[str] = set()
    for meta in papers:
        if meta.arxiv_id in seen:
            continue
        seen.add(meta.arxiv_id)
        status = store.paper_status(meta.arxiv_id)
        want_full = meta.arxiv_id in fulltext_ids
        if status == "fulltext" or (status == "abstract" and not want_full):
            rep.skipped += 1
            continue
        rep.attempted += 1
        try:
            paper_vec = dense.embed([f"{meta.title}\n{meta.abstract}"])[0]
        except Exception as e:  # noqa: BLE001
            rep.failed.append((meta.arxiv_id, f"embedding: {e}"))
            continue
        chunks, full_ok = [], False
        if want_full:
            try:
                chunks = chunker.chunk_paper(meta, extract_fn(meta))
                texts = [c.embed_text for c in chunks]
                d_vecs, s_vecs = dense.embed(texts), sparse.embed(texts)
                store.upsert_chunks(chunks, meta, d_vecs, s_vecs)
                full_ok = True
            except Exception as e:  # noqa: BLE001 — compté, visible dans le rapport
                log.warning("Texte intégral impossible pour %s : %s", meta.arxiv_id, e)
                rep.failed.append((meta.arxiv_id, str(e)))
                chunks = []
        abstract = chunker.abstract_chunk(meta)
        try:
            if full_ok:
                store.delete_chunks([abstract.id])
            elif meta.abstract.strip():
                # Sans texte intégral, le résumé seul reste trouvable par la recherche.
                text = [abstract.embed_text]
                store.upsert_chunks([abstract], meta, dense.embed(text), sparse.embed(text))
        except Exception as e:  # noqa: BLE001
            rep.failed.append((meta.arxiv_id, f"résumé : {e}"))
            continue
        store.upsert_paper(meta, paper_vec, fulltext=full_ok)
        rep.indexed += 1
        rep.chunks += len(chunks)
    return rep
