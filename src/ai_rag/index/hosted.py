"""Index hébergé : récupère le stockage, lance Qdrant, et republie après une ingestion."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from ai_rag.config import settings
from ai_rag.index import hub
from ai_rag.index.server import QdrantServer


@contextmanager
def hosted_index(write: bool) -> Iterator[None]:
    """Sans HF_DATASET : ne fait rien (Qdrant local, mémoire ou QDRANT_URL).

    Avec : télécharge l'index, lance un serveur Qdrant dessus et y pointe `settings.qdrant_url`.
    En écriture, republie l'index à la sortie, jamais après une erreur.
    """
    if not settings.hf_dataset:
        yield
        return
    storage = Path(settings.qdrant_storage)
    hub.pull(settings.hf_dataset, storage)
    server = QdrantServer(settings.qdrant_bin, storage)
    previous = settings.qdrant_url, settings.qdrant_api_key
    settings.qdrant_url, settings.qdrant_api_key = server.start(), ""
    try:
        yield
    finally:
        settings.qdrant_url, settings.qdrant_api_key = previous
        server.stop()
    if write:
        hub.push(settings.hf_dataset, storage)
