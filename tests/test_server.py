"""Intégration avec le vrai binaire Qdrant (QDRANT_BIN, ou `qdrant` dans le PATH) ; ignoré sinon."""

from __future__ import annotations

import os
import shutil
from datetime import date
from pathlib import Path

import pytest
from fakes import DIM, FakeDense, FakeSparse
from qdrant_client import QdrantClient

from ai_rag.index import hub
from ai_rag.index.server import QdrantServer
from ai_rag.index.store import Store
from ai_rag.models import Chunk, PaperMeta

BIN = os.environ.get("QDRANT_BIN") or shutil.which("qdrant")
pytestmark = pytest.mark.skipif(not BIN, reason="binaire Qdrant absent (QDRANT_BIN)")


def _fill(store: Store) -> None:
    meta = PaperMeta(
        arxiv_id="2002.05709", title="SimCLR", abstract="a", published=date(2020, 2, 13)
    )
    chunk = Chunk(
        id="00000000-0000-0000-0000-000000000001",
        arxiv_id=meta.arxiv_id,
        section_idx=0,
        chunk_idx=0,
        section="Intro",
        text="zorblax contrastive objective",
    )
    store.upsert_paper(meta, FakeDense().embed_query("simclr"), fulltext=True)
    store.upsert_chunks(
        [chunk], meta, [FakeDense().embed_query(chunk.text)], [FakeSparse().embed_query(chunk.text)]
    )


def _search(store: Store) -> list[str]:
    hits = store.hybrid_search(
        [FakeDense().embed_query("zorblax")], [FakeSparse().embed_query("zorblax")], limit=5
    )
    return [h.chunk.arxiv_id for h in hits]


def test_storage_survives_stop_pack_and_restart_elsewhere(tmp_path: Path) -> None:
    first = QdrantServer(BIN, tmp_path / "a", port=6390)
    store = Store(QdrantClient(url=first.start()), dim=DIM)
    try:
        store.ensure_collections()
        _fill(store)
        assert _search(store) == ["2002.05709"]
    finally:
        first.stop()

    archive = hub.pack(tmp_path / "a", tmp_path / "index.tar.gz")
    hub.unpack(archive, tmp_path / "b")

    second = QdrantServer(BIN, tmp_path / "b", port=6392)
    store = Store(QdrantClient(url=second.start()), dim=DIM)
    try:
        store.ensure_collections()  # ne recrée rien : les collections existent
        assert store.paper_status("2002.05709") == "fulltext"
        assert _search(store) == ["2002.05709"]
    finally:
        second.stop()


def test_hosted_index_round_trip_through_a_dataset(tmp_path: Path, monkeypatch) -> None:
    from test_hub import FakeApi

    from ai_rag.config import settings
    from ai_rag.index import hosted
    from ai_rag.index.store import _make_client

    api = FakeApi(tmp_path / "remote")
    api.root.mkdir()
    monkeypatch.setattr(hub, "_api", lambda a=None: api)
    monkeypatch.setattr(settings, "hf_dataset", "me/index")
    monkeypatch.setattr(settings, "qdrant_bin", BIN)
    monkeypatch.setattr(settings, "qdrant_url", "")

    # GitHub Actions : base vide, ingestion, publication
    monkeypatch.setattr(settings, "qdrant_storage", str(tmp_path / "actions"))
    with hosted.hosted_index(write=True):
        store = Store(_make_client(), dim=DIM)
        store.ensure_collections()
        _fill(store)
    assert (tmp_path / "remote" / hub.ARCHIVE).exists()

    # Space : récupère l'index publié, en lecture seule
    monkeypatch.setattr(settings, "qdrant_storage", str(tmp_path / "space"))
    with hosted.hosted_index(write=False):
        store = Store(_make_client(), dim=DIM)
        store.ensure_collections()
        assert _search(store) == ["2002.05709"]
