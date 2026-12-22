"""Store Qdrant : collections `papers`, `chunks` (dense + BM25, fusion RRF) et `meta`."""

from __future__ import annotations

import logging
import uuid
import warnings
from datetime import date, timedelta
from functools import lru_cache
from typing import Any, Literal

from qdrant_client import QdrantClient
from qdrant_client import models as qm

from ai_rag.config import settings
from ai_rag.models import Chunk, PaperMeta, ScoredChunk

log = logging.getLogger(__name__)

PAPERS, CHUNKS, META = "papers", "chunks", "meta"


def paper_point_id(arxiv_id: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, arxiv_id))


def _paper_payload(meta: PaperMeta) -> dict[str, Any]:
    d = meta.model_dump(mode="json")
    d["authors"] = d["authors"][:8]
    d["published_ord"] = meta.published.toordinal()
    return d


class Store:
    def __init__(self, client: QdrantClient | None = None, dim: int = 1024) -> None:
        self.client = client or _make_client()
        self.dim = dim

    # ------------------------------------------------------------ schéma
    def ensure_collections(self) -> None:
        existing = {c.name for c in self.client.get_collections().collections}
        if PAPERS not in existing:
            self.client.create_collection(
                PAPERS,
                vectors_config=qm.VectorParams(size=self.dim, distance=qm.Distance.COSINE),
                on_disk_payload=True,
            )
        if CHUNKS not in existing:
            self.client.create_collection(
                CHUNKS,
                vectors_config={
                    "dense": qm.VectorParams(
                        size=self.dim, distance=qm.Distance.COSINE, on_disk=True
                    )
                },
                sparse_vectors_config={
                    "bm25": qm.SparseVectorParams(
                        modifier=qm.Modifier.IDF, index=qm.SparseIndexParams(on_disk=True)
                    )
                },
                on_disk_payload=True,  # offre gratuite Qdrant : 1 Go de RAM
                quantization_config=qm.ScalarQuantization(
                    scalar=qm.ScalarQuantizationConfig(
                        type=qm.ScalarType.INT8, quantile=0.99, always_ram=True
                    )
                ),
                hnsw_config=qm.HnswConfigDiff(m=16, ef_construct=128),
            )
        if META not in existing:
            self.client.create_collection(
                META, vectors_config=qm.VectorParams(size=1, distance=qm.Distance.DOT)
            )
        for coll, field, schema in [
            (PAPERS, "published_ord", qm.PayloadSchemaType.INTEGER),
            (PAPERS, "source", qm.PayloadSchemaType.KEYWORD),
            (CHUNKS, "arxiv_id", qm.PayloadSchemaType.KEYWORD),
            (CHUNKS, "paper.domains", qm.PayloadSchemaType.KEYWORD),
            (CHUNKS, "paper.published_ord", qm.PayloadSchemaType.INTEGER),
        ]:
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore", UserWarning)  # sans effet en mode local
                    self.client.create_payload_index(coll, field, field_schema=schema)
            except Exception as e:  # noqa: BLE001 — index déjà présent / mode local
                log.debug("payload index %s.%s : %s", coll, field, e)

    # ------------------------------------------------------------ papiers
    def paper_status(self, arxiv_id: str) -> Literal["absent", "abstract", "fulltext"]:
        pts = self.client.retrieve(PAPERS, [paper_point_id(arxiv_id)], with_payload=["fulltext"])
        if not pts:
            return "absent"
        return "fulltext" if (pts[0].payload or {}).get("fulltext") else "abstract"

    def has_paper(self, arxiv_id: str) -> bool:
        return self.paper_status(arxiv_id) != "absent"

    def upsert_paper(self, meta: PaperMeta, vector: list[float], fulltext: bool) -> None:
        payload = _paper_payload(meta) | {"fulltext": fulltext}
        self.client.upsert(
            PAPERS,
            [qm.PointStruct(id=paper_point_id(meta.arxiv_id), vector=vector, payload=payload)],
        )

    def get_paper(self, arxiv_id: str) -> PaperMeta | None:
        pts = self.client.retrieve(PAPERS, [paper_point_id(arxiv_id)], with_payload=True)
        return PaperMeta.model_validate(pts[0].payload) if pts else None

    def set_tldr(self, arxiv_id: str, tldr: str) -> None:
        self.client.set_payload(PAPERS, {"tldr_fr": tldr}, points=[paper_point_id(arxiv_id)])

    def recent_papers(self, days: int, limit: int) -> list[PaperMeta]:
        since = (date.today() - timedelta(days=days)).toordinal()
        flt = qm.Filter(must=[qm.FieldCondition(key="published_ord", range=qm.Range(gte=since))])
        papers: list[PaperMeta] = []
        offset = None
        while True:
            pts, offset = self.client.scroll(
                PAPERS, scroll_filter=flt, limit=256, offset=offset, with_payload=True
            )
            papers.extend(PaperMeta.model_validate(p.payload) for p in pts)
            if offset is None:
                break
        papers.sort(key=lambda p: (p.upvotes or 0, p.published), reverse=True)
        return papers[:limit]

    # ------------------------------------------------------------ chunks
    def upsert_chunks(
        self,
        chunks: list[Chunk],
        meta: PaperMeta,
        dense: list[list[float]],
        sparse: list[qm.SparseVector],
    ) -> None:
        if not (len(chunks) == len(dense) == len(sparse)):
            raise ValueError("chunks, dense et sparse doivent avoir la même longueur")
        paper = _paper_payload(meta)
        paper.pop("abstract", None)
        points = [
            qm.PointStruct(
                id=c.id,
                vector={"dense": d, "bm25": s},
                payload=c.model_dump(exclude={"embed_text"}) | {"paper": paper},
            )
            for c, d, s in zip(chunks, dense, sparse, strict=True)
        ]
        for i in range(0, len(points), 128):
            self.client.upsert(CHUNKS, points[i : i + 128])

    def delete_chunks(self, ids: list[str]) -> None:
        self.client.delete(CHUNKS, points_selector=qm.PointIdsList(points=ids))

    def hybrid_search(
        self,
        dense_q: list[list[float]],
        sparse_q: list[qm.SparseVector],
        limit: int = 40,
        since: date | None = None,
        domains: list[str] | None = None,
        arxiv_ids: list[str] | None = None,
    ) -> list[ScoredChunk]:
        must: list[qm.Condition] = []
        if since:
            must.append(
                qm.FieldCondition(key="paper.published_ord", range=qm.Range(gte=since.toordinal()))
            )
        if domains:
            # Les papiers du jour n'ont pas de domaine : on les garde (le reranking trie).
            must.append(
                qm.Filter(
                    should=[
                        qm.FieldCondition(key="paper.domains", match=qm.MatchAny(any=domains)),
                        qm.IsEmptyCondition(is_empty=qm.PayloadField(key="paper.domains")),
                    ]
                )
            )
        if arxiv_ids:
            must.append(qm.FieldCondition(key="arxiv_id", match=qm.MatchAny(any=arxiv_ids)))
        flt = qm.Filter(must=must) if must else None
        prefetch = [qm.Prefetch(query=v, using="dense", limit=limit, filter=flt) for v in dense_q]
        prefetch += [qm.Prefetch(query=v, using="bm25", limit=limit, filter=flt) for v in sparse_q]
        res = self.client.query_points(
            CHUNKS,
            prefetch=prefetch,
            query=qm.FusionQuery(fusion=qm.Fusion.RRF),
            limit=limit,
            with_payload=True,
        )
        out: list[ScoredChunk] = []
        for p in res.points:
            payload = dict(p.payload or {})
            paper = payload.pop("paper")
            out.append(
                ScoredChunk(
                    chunk=Chunk.model_validate(payload),
                    paper=PaperMeta.model_validate(paper),
                    score=float(p.score),
                )
            )
        return out

    # ------------------------------------------------------------ maintenance
    def delete_old_news(self, before: date, keep: set[str]) -> int:
        flt = qm.Filter(
            must=[
                qm.FieldCondition(key="source", match=qm.MatchValue(value="daily")),
                qm.FieldCondition(key="published_ord", range=qm.Range(lt=before.toordinal())),
            ]
        )
        doomed: list[str] = []
        offset = None
        while True:
            pts, offset = self.client.scroll(
                PAPERS, scroll_filter=flt, limit=256, offset=offset, with_payload=["arxiv_id"]
            )
            doomed += [p.payload["arxiv_id"] for p in pts if p.payload["arxiv_id"] not in keep]
            if offset is None:
                break
        if not doomed:
            return 0
        self.client.delete(
            CHUNKS,
            points_selector=qm.FilterSelector(
                filter=qm.Filter(
                    must=[qm.FieldCondition(key="arxiv_id", match=qm.MatchAny(any=doomed))]
                )
            ),
        )
        self.client.delete(PAPERS, points_selector=[paper_point_id(i) for i in doomed])
        return len(doomed)

    def counts(self) -> dict[str, int]:
        return {
            "papers": self.client.count(PAPERS, exact=True).count,
            "chunks": self.client.count(CHUNKS, exact=True).count,
        }

    # ------------------------------------------------------------ meta
    def get_meta(self, key: str) -> dict[str, Any] | None:
        pts = self.client.retrieve(META, [paper_point_id(f"meta:{key}")], with_payload=True)
        return (pts[0].payload or {}).get("value") if pts else None

    def set_meta(self, key: str, value: dict[str, Any]) -> None:
        self.client.upsert(
            META,
            [
                qm.PointStruct(
                    id=paper_point_id(f"meta:{key}"), vector=[1.0], payload={"value": value}
                )
            ],
        )


def _make_client() -> QdrantClient:
    if settings.qdrant_url:
        return QdrantClient(
            url=settings.qdrant_url, api_key=settings.qdrant_api_key or None, timeout=60
        )
    if settings.qdrant_path:
        return QdrantClient(path=settings.qdrant_path)
    return QdrantClient(":memory:")


@lru_cache(maxsize=1)
def get_store() -> Store:
    store = Store()
    store.ensure_collections()
    return store
