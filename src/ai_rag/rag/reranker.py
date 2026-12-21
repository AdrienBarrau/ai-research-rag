"""Reranking par cross-encoder multilingue (bge-reranker-v2-m3)."""

from __future__ import annotations

import math
from functools import lru_cache

from ai_rag.config import settings
from ai_rag.models import ScoredChunk


class Reranker:
    def __init__(self, model_name: str | None = None) -> None:
        import torch
        from sentence_transformers import CrossEncoder

        device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = CrossEncoder(
            model_name or settings.reranker_model,
            max_length=512,
            device=device,
            cache_folder=str(settings.hf_cache_dir),
        )

    def rerank(self, query: str, items: list[ScoredChunk], top_k: int) -> list[ScoredChunk]:
        if not items:
            return []
        pairs = [(query, f"{it.paper.title}\n{it.chunk.text}") for it in items]
        scores = [
            float(s) for s in self.model.predict(pairs, batch_size=16, show_progress_bar=False)
        ]
        if any(s < 0 or s > 1 for s in scores):  # logits → probabilités
            scores = [1 / (1 + math.exp(-s)) for s in scores]
        for it, s in zip(items, scores, strict=True):
            it.score = s
        return sorted(items, key=lambda x: x.score, reverse=True)[:top_k]


@lru_cache(maxsize=1)
def get_reranker() -> Reranker:
    return Reranker()
