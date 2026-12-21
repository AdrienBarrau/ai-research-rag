"""Modèles de données partagés par l'ingestion, l'index et la recherche."""

from __future__ import annotations

import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

_ID_RE = re.compile(r"(\d{4}\.\d{4,5}|[a-z\-]+(?:\.[A-Z]{2})?/\d{7})(?:v\d+)?", re.IGNORECASE)

PaperSource = Literal["foundation", "daily", "notion", "live"]


def canonical_id(raw: str) -> str:
    """Identifiant arXiv sans préfixe d'URL ni suffixe de version."""
    raw = raw.strip()
    m = _ID_RE.search(raw.split("arxiv.org/")[-1].removeprefix("arXiv:"))
    if not m:
        raise ValueError(f"Identifiant arXiv invalide : {raw!r}")
    return m.group(1)


class PaperMeta(BaseModel):
    arxiv_id: str
    title: str
    authors: list[str] = Field(default_factory=list)
    abstract: str = ""
    published: date
    categories: list[str] = Field(default_factory=list)
    citations: int | None = None
    upvotes: int | None = None
    domains: list[str] = Field(default_factory=list)
    source: PaperSource = "foundation"
    tldr_fr: str | None = None

    @field_validator("arxiv_id")
    @classmethod
    def _canon(cls, v: str) -> str:
        return canonical_id(v)

    @property
    def abs_url(self) -> str:
        return f"https://arxiv.org/abs/{self.arxiv_id}"

    @property
    def pdf_url(self) -> str:
        return f"https://arxiv.org/pdf/{self.arxiv_id}"


class Section(BaseModel):
    title: str
    text: str


class Chunk(BaseModel):
    id: str
    arxiv_id: str
    section_idx: int
    chunk_idx: int
    section: str
    text: str
    embed_text: str = ""  # sert à l'embedding, non stocké dans Qdrant


class ScoredChunk(BaseModel):
    chunk: Chunk
    paper: PaperMeta
    score: float
    live: bool = False
