"""Embeddings locaux : dense (bge-m3) et sparse (BM25). Jamais de vecteur nul silencieux."""

from __future__ import annotations

import logging
import math
from functools import lru_cache
from typing import Any

from qdrant_client.models import SparseVector

from ai_rag.config import settings

log = logging.getLogger(__name__)


class EmbeddingError(RuntimeError):
    pass


class DenseEmbedder:
    def __init__(self, model_name: str | None = None, model: Any | None = None) -> None:
        if model is None:
            import torch
            from sentence_transformers import SentenceTransformer

            device = "cuda" if torch.cuda.is_available() else "cpu"
            model = SentenceTransformer(
                model_name or settings.dense_model,
                device=device,
                cache_folder=str(settings.hf_cache_dir),
            )
            if device == "cuda":
                model.half()
            log.info("Modèle dense %s chargé sur %s", model_name or settings.dense_model, device)
        self.model = model

    def embed(self, texts: list[str], batch_size: int = 16) -> list[list[float]]:
        if not texts:
            return []
        arr = self.model.encode(
            texts,
            batch_size=batch_size,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        out = [[float(x) for x in row] for row in arr]
        for row in out:
            norm = math.sqrt(sum(x * x for x in row))
            if not math.isfinite(norm) or norm < 1e-6:
                raise EmbeddingError("embedding nul ou non fini")
        return out

    def embed_query(self, text: str) -> list[float]:
        return self.embed([text])[0]


class SparseEmbedder:
    def __init__(self, model_name: str | None = None) -> None:
        from fastembed import SparseTextEmbedding

        self.model = SparseTextEmbedding(
            model_name or settings.sparse_model, cache_dir=str(settings.hf_cache_dir)
        )

    @staticmethod
    def _to_qdrant(e: Any) -> SparseVector:
        return SparseVector(indices=e.indices.tolist(), values=e.values.tolist())

    def embed(self, texts: list[str]) -> list[SparseVector]:
        return [self._to_qdrant(e) for e in self.model.embed(texts)]

    def embed_query(self, text: str) -> SparseVector:
        return self._to_qdrant(next(iter(self.model.query_embed(text))))


@lru_cache(maxsize=1)
def get_dense() -> DenseEmbedder:
    return DenseEmbedder()


@lru_cache(maxsize=1)
def get_sparse() -> SparseEmbedder:
    return SparseEmbedder()
