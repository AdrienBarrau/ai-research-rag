"""Chargement des notions rédigées (content/notions/*.json)."""

from __future__ import annotations

import json
from pathlib import Path

from ai_rag.config import settings
from ai_rag.learn.schema import NotionContent


def notions_dir() -> Path:
    return settings.content_dir / "notions"


def notion_path(notion_id: str) -> Path:
    return notions_dir() / f"{notion_id}.json"


def load_notion(notion_id: str) -> NotionContent | None:
    path = notion_path(notion_id)
    if not path.is_file():
        return None
    return NotionContent.model_validate(json.loads(path.read_text(encoding="utf-8")))


def list_notions() -> list[NotionContent]:
    if not notions_dir().is_dir():
        return []
    return [
        NotionContent.model_validate(json.loads(p.read_text(encoding="utf-8")))
        for p in sorted(notions_dir().glob("*.json"))
    ]


def sheet_text(n: NotionContent) -> str:
    s = n.sheet
    return (
        f"# {n.title}\n\n{n.summary}\n\n## Intuition\n{s.intuition_md}\n\n## Formalisme\n"
        f"{s.formalism_md}\n\n## Exemple\n{s.example_md}\n\n## Pièges\n"
        + "\n".join(f"- {p}" for p in s.pitfalls)
    )
