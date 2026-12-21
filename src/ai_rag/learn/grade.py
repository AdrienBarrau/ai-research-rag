"""Correction des questions ouvertes par le LLM, avec la grille de la notion."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from ai_rag.learn.content import load_notion

PROMPT = """Tu es un enseignant exigeant mais bienveillant en IA. Corrige la réponse d'un étudiant.

Question : {question}

Grille (points attendus) :
{rubric}

Réponse modèle : {model_answer}

Réponds UNIQUEMENT en JSON :
{{"score": <entier 0 à 4>, "verdict_md": "<2 à 4 phrases en français : ce qui est juste, ce qui manque ou est faux, un conseil>", "missing": [<points de la grille absents ou faux, recopiés tels quels>]}}
Barème : 4 = tous les points, justes et précis ; 0 = hors sujet ou faux. Ne sois pas dupe d'une
réponse vague qui répète les mots de la question."""


class Grade(BaseModel):
    score: int
    verdict_md: str
    missing: list[str]


def grade(notion_id: str, question_idx: int, answer: str, llm: Any) -> Grade:
    notion = load_notion(notion_id)
    if notion is None:
        raise KeyError(f"Notion inconnue : {notion_id}")
    if not 0 <= question_idx < len(notion.open_questions):
        raise KeyError(f"Question inconnue : {question_idx}")
    q = notion.open_questions[question_idx]
    data = llm.complete_json(
        [
            {
                "role": "system",
                "content": PROMPT.format(
                    question=q.question_md,
                    rubric="\n".join(f"- {r}" for r in q.rubric),
                    model_answer=q.model_answer_md,
                ),
            },
            {"role": "user", "content": f"Réponse de l'étudiant :\n{answer[:4000]}"},
        ]
    )
    try:
        score = int(data.get("score", 0))
    except (TypeError, ValueError):
        score = 0
    return Grade(
        score=max(0, min(4, score)),
        verdict_md=str(data.get("verdict_md", "")).strip() or "Correction indisponible.",
        missing=[str(m) for m in data.get("missing") or []],
    )
