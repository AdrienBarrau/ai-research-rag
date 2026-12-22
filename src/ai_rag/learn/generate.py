"""Générateur de notions (statut draft) : few-shot sur une notion relue + passages des papiers clés.

Usage : python -m ai_rag.learn.generate <notion-id> | --domain <id> | --missing [--force]
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from typing import Any

from pydantic import ValidationError

from ai_rag.config import settings
from ai_rag.curriculum import load_curriculum, notion_index
from ai_rag.learn.content import list_notions, load_notion, notion_path, notions_dir
from ai_rag.learn.schema import NotionContent
from ai_rag.llm import LLMError
from ai_rag.rag.answer import format_context

log = logging.getLogger(__name__)


class ReviewedContentError(RuntimeError):
    pass


SYSTEM = """Tu es l'auteur d'un manuel de référence en IA, en français, pour des ingénieurs et étudiants
de master. Tu écris une fiche de notion au niveau de qualité de l'exemple fourni : intuition claire,
formalisme exact (LaTeX entre $...$ ou $$...$$), exemple concret (pseudo-code ou calcul), pièges et
idées reçues, liens avec d'autres notions, papiers fondateurs RÉELS (uniquement ceux fournis).
Les flashcards testent une idée chacune. Les QCM ont 4 choix plausibles, une seule bonne réponse
(index 0 à 3, varie sa position), et une explication qui dit pourquoi les autres sont fausses.
Les questions ouvertes ont une grille de 3 à 5 points vérifiables.
N'invente aucun résultat chiffré absent des extraits. Réponds UNIQUEMENT avec le JSON de la notion,
même structure exacte que l'exemple."""


def _reference(domain_id: str) -> NotionContent | None:
    reviewed = [n for n in list_notions() if n.status == "reviewed"]
    same = [n for n in reviewed if n.domain == domain_id]
    return (same or reviewed or [None])[0]


def _passages(key_papers: list[str], query: str, pipeline: Any | None) -> str:
    if pipeline is None:
        return ""
    try:
        return format_context(pipeline.retrieve(query, mode="fast", arxiv_ids=key_papers))
    except Exception as e:  # noqa: BLE001
        log.warning("Pas de passages RAG : %s", e)
        return ""


def generate_notion(
    notion_id: str, llm: Any, pipeline: Any | None = None, force: bool = False
) -> NotionContent:
    idx = notion_index()
    if notion_id not in idx:
        raise KeyError(f"Notion inconnue : {notion_id}")
    domain, ref = idx[notion_id]
    existing = load_notion(notion_id)
    if existing is not None and existing.status == "reviewed":
        raise ReviewedContentError(f"{notion_id} est relue : le générateur ne l'écrase jamais.")
    if existing is not None and not force:
        return existing

    example = _reference(domain.id)
    prereqs = [idx[p][1].title for p in ref.prerequisites if p in idx]
    brief = {
        "id": notion_id,
        "domain": domain.id,
        "title": ref.title,
        "summary": ref.summary,
        "prerequisites": prereqs,
        "key_papers": ref.key_papers,
        "notions_liables": [n.id for d in load_curriculum() for n in d.notions][:200],
    }
    user = f"## Notion à rédiger\n{json.dumps(brief, ensure_ascii=False, indent=1)}\n\n"
    passages = _passages(ref.key_papers, f"{ref.title}. {ref.summary}", pipeline)
    if passages:
        user += f"## Extraits des papiers clés\n{passages}\n\n"
    if example is not None:
        user += (
            f"## Exemple de notion (format et niveau attendus)\n{example.model_dump_json(indent=1)}"
        )
    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}]

    last: Exception | None = None
    for _ in range(2):
        data = llm.complete_json(messages, max_tokens=settings.generate_max_tokens)
        data |= {"id": notion_id, "domain": domain.id, "status": "draft", "title": ref.title}
        try:
            notion = NotionContent.model_validate(data)
        except ValidationError as e:
            last = e
            continue
        notions_dir().mkdir(parents=True, exist_ok=True)
        notion_path(notion_id).write_text(notion.model_dump_json(indent=2), encoding="utf-8")
        return notion
    raise LLMError(f"Notion {notion_id} invalide après 2 essais : {last}")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m ai_rag.learn.generate", description=__doc__)
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("notion", nargs="?")
    g.add_argument("--domain")
    g.add_argument("--missing", action="store_true")
    p.add_argument("--force", action="store_true")
    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO)

    from ai_rag.llm import get_llm

    llm = get_llm()
    try:
        from ai_rag.api.deps import build_pipeline

        pipeline = build_pipeline()
    except Exception as e:  # noqa: BLE001
        log.warning("Pipeline indisponible, génération sans passages : %s", e)
        pipeline = None

    domains = load_curriculum()
    if args.notion:
        targets = [args.notion]
    elif args.domain:
        targets = [n.id for d in domains if d.id == args.domain for n in d.notions]
    else:
        targets = [n.id for d in domains for n in d.notions if load_notion(n.id) is None]
    errors = 0
    for nid in targets:
        try:
            generate_notion(nid, llm, pipeline, force=args.force)
            log.info("✓ %s", nid)
        except ReviewedContentError as e:
            log.info("= %s", e)
        except (LLMError, KeyError) as e:
            errors += 1
            log.error("✗ %s : %s", nid, e)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
