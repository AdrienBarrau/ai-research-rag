"""Tuteur contextualisé sur une notion : fiche + passages des papiers clés."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from ai_rag.curriculum import notion_index
from ai_rag.learn.content import load_notion, sheet_text
from ai_rag.llm import LLMError
from ai_rag.rag.answer import format_context, source_dict

BASE = """Tu es un tuteur en IA, chaleureux et précis, qui parle français. L'étudiant travaille la notion
« {title} ». Appuie-toi sur la fiche ci-dessous et sur les extraits de papiers (cite-les [n]).
Utilise LaTeX ($...$) pour les formules. Reste concis : 120 à 250 mots par réponse."""

SOCRATIC = """Mode socratique : ne donne PAS la réponse directement. Pose une question à la fois qui
guide l'étudiant vers la compréhension, réagis à ce qu'il répond, corrige ses erreurs avec tact,
et ne donne l'explication complète que s'il la demande explicitement ou après trois échanges."""


def stream(
    notion_id: str, messages: list[dict], socratic: bool, pipeline: Any, llm: Any
) -> Iterator[dict]:
    notion = load_notion(notion_id)
    if notion is None:
        yield {"type": "error", "message": f"Notion inconnue : {notion_id}"}
        return
    ref = notion_index().get(notion_id)
    key_papers = ref[1].key_papers if ref else [p.arxiv_id for p in notion.sheet.papers]
    question = next((m["content"] for m in reversed(messages) if m.get("role") == "user"), "")
    try:
        sources = pipeline.retrieve(question, mode="fast", arxiv_ids=key_papers) if question else []
    except Exception:  # noqa: BLE001 — le tuteur marche aussi sans passages
        sources = []
    yield {"type": "sources", "items": [source_dict(i, s) for i, s in enumerate(sources, 1)]}

    system = BASE.format(title=notion.title)
    if socratic:
        system += "\n\n" + SOCRATIC
    system += f"\n\n## Fiche\n{sheet_text(notion)}"
    if sources:
        system += f"\n\n## Extraits de papiers\n{format_context(sources)}"
    chat = [{"role": "system", "content": system}]
    chat += [
        {"role": m["role"], "content": str(m["content"])[:4000]}
        for m in messages[-10:]
        if m.get("role") in {"user", "assistant"} and m.get("content")
    ]
    try:
        for tok in llm.stream(chat, max_tokens=900):
            yield {"type": "token", "text": tok}
    except LLMError as e:
        yield {"type": "error", "message": str(e)}
        return
    yield {"type": "done"}
