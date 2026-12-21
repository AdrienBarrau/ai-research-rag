"""Taxonomie des notions IA (content/curriculum.yaml), partagée avec l'ingestion."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml
from pydantic import BaseModel, Field

from ai_rag.config import settings


class NotionRef(BaseModel):
    id: str
    title: str
    summary: str
    prerequisites: list[str] = Field(default_factory=list)
    key_papers: list[str] = Field(default_factory=list)


class Domain(BaseModel):
    id: str
    title: str
    tagline: str
    icon: str
    openalex_query: str
    notions: list[NotionRef]


@lru_cache(maxsize=4)
def _load(path: Path) -> tuple[Domain, ...]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    return tuple(Domain.model_validate(d) for d in data["domains"])


def load_curriculum(path: Path | None = None) -> list[Domain]:
    return list(_load(path or settings.content_dir / "curriculum.yaml"))


def notion_index() -> dict[str, tuple[Domain, NotionRef]]:
    return {n.id: (d, n) for d in load_curriculum() for n in d.notions}


def all_key_papers() -> dict[str, list[str]]:
    """arxiv_id -> ids des domaines dont une notion cite ce papier."""
    out: dict[str, list[str]] = {}
    for d in load_curriculum():
        for n in d.notions:
            for pid in n.key_papers:
                doms = out.setdefault(pid, [])
                if d.id not in doms:
                    doms.append(d.id)
    return out
