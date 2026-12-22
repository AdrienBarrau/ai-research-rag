"""Choix du processeur des modèles (embeddings, reranker)."""

from __future__ import annotations

from ai_rag.config import settings


def resolve_device() -> str:
    if settings.torch_device != "auto":
        return settings.torch_device
    import torch

    return "cuda" if torch.cuda.is_available() else "cpu"
