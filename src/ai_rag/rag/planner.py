"""Compréhension de la question : requêtes de recherche en anglais, filtre temporel, domaines."""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

from ai_rag.config import settings
from ai_rag.curriculum import load_curriculum

log = logging.getLogger(__name__)

PROMPT = """Tu prépares une recherche dans une base de papiers de recherche en IA (en anglais).
Date du jour : {today}. Domaines disponibles : {domains}.

Réponds UNIQUEMENT avec un objet JSON :
{{"queries": [...], "since": ..., "domains": [...]}}
- queries : 1 à 3 requêtes de recherche EN ANGLAIS, riches en termes techniques (noms de méthodes,
  de modèles, de benchmarks), qui couvrent les facettes de la question.
- since : "week", "month" ou "year" si la question porte sur l'actualité récente, une année
  ("2024") si elle demande depuis une date, sinon null.
- domains : 0 à 2 ids de domaines parmi la liste, seulement si la question est clairement ciblée."""


@dataclass
class QueryPlan:
    queries: list[str]
    since: date | None = None
    domains: list[str] = field(default_factory=list)


def _since(value: Any, today: date) -> date | None:
    if not value:
        return None
    v = str(value).strip().lower()
    spans = {"week": 7, "month": 30, "year": 365}
    if v in spans:
        return today - timedelta(days=spans[v])
    if re.fullmatch(r"(19|20)\d\d", v):
        return date(int(v), 1, 1)
    return None


def plan(question: str, llm: Any) -> QueryPlan:
    today = date.today()
    domain_ids = [d.id for d in load_curriculum()]
    try:
        data = llm.complete_json(
            [
                {
                    "role": "system",
                    "content": PROMPT.format(today=today, domains=", ".join(domain_ids)),
                },
                {"role": "user", "content": question},
            ],
            model=settings.llm_fast_model,
        )
        queries = [q.strip() for q in data.get("queries", []) if isinstance(q, str) and q.strip()][
            :3
        ]
        if not queries:
            raise ValueError("aucune requête")
        domains = [d for d in data.get("domains") or [] if d in domain_ids][:2]
        return QueryPlan(queries=queries, since=_since(data.get("since"), today), domains=domains)
    except Exception as e:  # noqa: BLE001 — la recherche doit marcher même sans planner
        log.warning("Planner indisponible (%s) : requête brute", e)
        return QueryPlan(queries=[question])
