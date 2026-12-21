"""Assemblage des services (réels ou factices) utilisés par l'API."""

from __future__ import annotations

import logging
import os
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any

from ai_rag.llm import LLMError

log = logging.getLogger(__name__)


@dataclass
class Services:
    pipeline: Any  # ResearchPipeline : retrieve(), stream()
    llm: Any  # complete_json(), stream()
    store: Any  # recent_papers(), get_meta(), counts()
    mode: str = "live"


class UnavailableLLM:
    """Remplaçant quand GROQ_API_KEY manque : chaque appel lève une erreur lisible."""

    def __init__(self, reason: str) -> None:
        self.reason = reason

    def complete(self, *a: Any, **k: Any) -> str:
        raise LLMError(self.reason)

    def complete_json(self, *a: Any, **k: Any) -> dict:
        raise LLMError(self.reason)

    def stream(self, *a: Any, **k: Any) -> Iterator[str]:
        raise LLMError(self.reason)


def build_pipeline() -> Any:
    from ai_rag.index.embedding import get_dense, get_sparse
    from ai_rag.index.store import get_store
    from ai_rag.rag.pipeline import ResearchPipeline
    from ai_rag.rag.reranker import get_reranker

    try:
        from ai_rag.llm import get_llm

        llm: Any = get_llm()
    except LLMError as e:
        log.warning("LLM indisponible : %s", e)
        llm = UnavailableLLM(str(e))
    return ResearchPipeline(
        store=get_store(),
        llm=llm,
        reranker=get_reranker(),
        dense=get_dense(),
        sparse=get_sparse(),
    )


def real_services() -> Services:
    pipeline = build_pipeline()
    return Services(pipeline=pipeline, llm=pipeline.llm, store=pipeline.store, mode="live")


def default_services() -> Services:
    if os.environ.get("AI_RAG_FAKE") == "1":
        from ai_rag.api.fake import fake_services

        return fake_services()
    return real_services()
