from datetime import date, timedelta

import pytest
from fakes import DIM, FakeDense, FakeSparse
from qdrant_client import QdrantClient

from ai_rag.index.embedding import DenseEmbedder, EmbeddingError
from ai_rag.index.store import Store
from ai_rag.models import Chunk, PaperMeta

dense, sparse = FakeDense(), FakeSparse()
TODAY = date.today()


def _paper(pid: str, days_ago: int = 0, domains=None, source="daily", upvotes=0) -> PaperMeta:
    return PaperMeta(
        arxiv_id=pid,
        title=f"Paper {pid}",
        abstract="abstract",
        published=TODAY - timedelta(days=days_ago),
        domains=domains or [],
        source=source,
        upvotes=upvotes,
    )


def _chunks(p: PaperMeta, texts: list[str]) -> list[Chunk]:
    return [
        Chunk(
            id=f"00000000-0000-0000-0000-{abs(hash((p.arxiv_id, i))) % 10**12:012d}",
            arxiv_id=p.arxiv_id,
            section_idx=0,
            chunk_idx=i,
            section="Intro",
            text=t,
            embed_text=t,
        )
        for i, t in enumerate(texts)
    ]


def _index(store: Store, p: PaperMeta, texts: list[str]) -> None:
    store.upsert_paper(p, dense.embed_query(p.title), fulltext=True)
    cs = _chunks(p, texts)
    store.upsert_chunks(
        cs, p, dense.embed([c.embed_text for c in cs]), sparse.embed([c.embed_text for c in cs])
    )


@pytest.fixture()
def store() -> Store:
    s = Store(QdrantClient(":memory:"), dim=DIM)
    s.ensure_collections()
    return s


def _search(store: Store, q: str, **kw):
    return store.hybrid_search([dense.embed_query(q)], [sparse.embed_query(q)], limit=10, **kw)


def test_upsert_then_has_paper(store: Store) -> None:
    p = _paper("2401.00001")
    assert not store.has_paper(p.arxiv_id)
    _index(store, p, ["hello world"])
    assert store.has_paper(p.arxiv_id)
    assert store.paper_status(p.arxiv_id) == "fulltext"


def test_reupsert_is_idempotent(store: Store) -> None:
    p = _paper("2401.00001")
    _index(store, p, ["a b c", "d e f"])
    _index(store, p, ["a b c", "d e f"])
    assert store.counts() == {"papers": 1, "chunks": 2}


def test_hybrid_search_finds_rare_word(store: Store) -> None:
    _index(store, _paper("2401.00001"), ["generic text about models and training"])
    _index(store, _paper("2401.00002"), ["the zygomorphic attention trick is unusual"])
    res = _search(store, "zygomorphic")
    assert res[0].chunk.arxiv_id == "2401.00002"
    assert res[0].paper.title == "Paper 2401.00002"


def test_since_filter_excludes_old(store: Store) -> None:
    _index(store, _paper("2401.00001", days_ago=40), ["contrastive learning"])
    _index(store, _paper("2401.00002", days_ago=2), ["contrastive learning"])
    res = _search(store, "contrastive learning", since=TODAY - timedelta(days=7))
    assert {r.chunk.arxiv_id for r in res} == {"2401.00002"}


def test_domain_and_id_filters(store: Store) -> None:
    _index(store, _paper("2401.00001", domains=["agents"]), ["tool use"])
    _index(store, _paper("2401.00002", domains=["vision"]), ["tool use"])
    assert {r.chunk.arxiv_id for r in _search(store, "tool use", domains=["agents"])} == {
        "2401.00001"
    }
    assert {r.chunk.arxiv_id for r in _search(store, "tool use", arxiv_ids=["2401.00002"])} == {
        "2401.00002"
    }


def test_meta_roundtrip(store: Store) -> None:
    assert store.get_meta("digest:latest") is None
    store.set_meta("digest:latest", {"week": "2026-W51", "papers": [1, 2]})
    assert store.get_meta("digest:latest") == {"week": "2026-W51", "papers": [1, 2]}


def test_recent_papers_sorted_by_upvotes(store: Store) -> None:
    store.upsert_paper(
        _paper("2401.00001", days_ago=1, upvotes=5), dense.embed_query("a"), fulltext=False
    )
    store.upsert_paper(
        _paper("2401.00002", days_ago=2, upvotes=50), dense.embed_query("b"), fulltext=False
    )
    store.upsert_paper(
        _paper("2401.00003", days_ago=30, upvotes=99), dense.embed_query("c"), fulltext=False
    )
    assert [p.arxiv_id for p in store.recent_papers(days=7, limit=10)] == [
        "2401.00002",
        "2401.00001",
    ]


def test_delete_old_news_keeps_protected(store: Store) -> None:
    _index(store, _paper("2401.00001", days_ago=400), ["x"])
    _index(store, _paper("2401.00002", days_ago=400), ["y"])
    _index(store, _paper("2401.00003", days_ago=400, source="foundation"), ["z"])
    removed = store.delete_old_news(before=TODAY - timedelta(days=365), keep={"2401.00002"})
    assert removed == 1
    assert not store.has_paper("2401.00001")
    assert store.has_paper("2401.00002") and store.has_paper("2401.00003")
    assert store.counts()["chunks"] == 2


def test_dense_embedder_rejects_zero_vectors() -> None:
    class ZeroModel:
        def encode(self, texts, **kw):
            import numpy as np

            return np.zeros((len(texts), 4), dtype="float32")

    emb = DenseEmbedder(model=ZeroModel())
    with pytest.raises(EmbeddingError):
        emb.embed(["text"])


def test_chunks_collection_fits_qdrant_free_tier() -> None:
    """1 Go de RAM en offre gratuite : payloads et index BM25 sur disque, texte non dupliqué."""
    from ai_rag.index.store import CHUNKS

    client = QdrantClient(":memory:")
    calls: dict[str, dict] = {}
    original = client.create_collection

    def spy(name, **kw):
        calls[name] = kw
        return original(name, **kw)

    client.create_collection = spy  # type: ignore[method-assign]
    store = Store(client, dim=DIM)
    store.ensure_collections()
    assert calls[CHUNKS]["on_disk_payload"] is True
    assert calls[CHUNKS]["sparse_vectors_config"]["bm25"].index.on_disk is True
    assert calls[CHUNKS]["vectors_config"]["dense"].on_disk is True

    p = _paper("2401.00042")
    _index(store, p, ["some chunk text"])
    pts, _ = client.scroll(CHUNKS, limit=1, with_payload=True)
    assert "embed_text" not in pts[0].payload
    assert _search(store, "chunk")[0].chunk.text == "some chunk text"


def test_domain_filter_keeps_untagged_news(store: Store) -> None:
    """Les papiers du jour n'ont pas de domaine : un filtre de domaine ne doit pas les exclure."""
    _index(store, _paper("2401.00001", domains=["agents"]), ["tool use"])
    _index(store, _paper("2401.00002", domains=["vision"]), ["tool use"])
    _index(store, _paper("2412.00003", domains=[]), ["tool use"])
    got = {r.chunk.arxiv_id for r in _search(store, "tool use", domains=["agents"])}
    assert got == {"2401.00001", "2412.00003"}
