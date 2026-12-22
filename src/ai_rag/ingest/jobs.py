"""Jobs d'ingestion : fondations, papiers clés, actualité quotidienne, backfill, digest, purge."""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Any

from ai_rag.config import settings
from ai_rag.curriculum import all_key_papers, load_curriculum
from ai_rag.index.store import Store, get_store
from ai_rag.ingest.pipeline import IngestReport, ingest_papers
from ai_rag.llm import LLMError
from ai_rag.models import PaperMeta
from ai_rag.sources import arxiv_api, hf_daily, openalex

log = logging.getLogger(__name__)

TLDR_PER_DAY = 20
TLDR_PROMPT = (
    "Résume en UNE phrase de 30 mots maximum, en français, l'apport principal de ce papier de "
    "recherche. Pas de préambule, pas de guillemets."
)
DIGEST_PROMPT = """Tu es un chercheur en IA qui écrit la lettre hebdomadaire d'un labo, en français.
À partir des papiers les plus votés de la semaine (titre, votes, résumé), écris :
1. un titre accrocheur (une ligne, commençant par "# ") ;
2. 3 à 5 tendances, chacune en un paragraphe court qui cite les papiers concernés par leur numéro [n] ;
3. une ligne finale "À lire en priorité : [n]" avec le papier le plus marquant.
Sois précis et technique, sans superlatifs creux."""


def _llm_or_none(llm: Any | None) -> Any | None:
    if llm is not None:
        return llm
    try:
        from ai_rag.llm import get_llm

        return get_llm()
    except LLMError as e:
        log.warning("LLM indisponible (%s) : pas de TL;DR ni de digest", e)
        return None


def _add_tldrs(store: Store, papers: list[PaperMeta], llm: Any | None) -> None:
    if llm is None:
        return
    for p in papers:
        cur = store.get_paper(p.arxiv_id)
        if cur is None or cur.tldr_fr:
            continue
        try:
            tldr = llm.complete(
                [
                    {"role": "system", "content": TLDR_PROMPT},
                    {"role": "user", "content": f"Titre : {p.title}\n\nRésumé : {p.abstract}"},
                ],
                model=settings.llm_fast_model,
                max_tokens=120,
            )
        except LLMError as e:
            log.warning("TL;DR impossible (%s) — on continue sans", e)
            return
        if tldr:
            store.set_tldr(p.arxiv_id, tldr.strip().strip('"'))


def foundations(
    store: Store | None = None, per_domain: int | None = None, **kw: Any
) -> IngestReport:
    store = store or get_store()
    per_domain = per_domain or settings.foundations_per_domain
    domains_of: dict[str, list[str]] = {}
    citations: dict[str, int] = {}
    for d in load_curriculum():
        for aid, cites in openalex.top_cited(d.openalex_query, n=per_domain):
            domains_of.setdefault(aid, []).append(d.id)
            citations[aid] = cites
    papers = arxiv_api.fetch_by_ids(sorted(domains_of), source="foundation")
    for p in papers:
        p.domains, p.citations = domains_of.get(p.arxiv_id, []), citations.get(p.arxiv_id)
    return ingest_papers(papers, {p.arxiv_id for p in papers}, store, job="foundations", **kw)


def notion_papers(store: Store | None = None, **kw: Any) -> IngestReport:
    store = store or get_store()
    mapping = all_key_papers()
    papers = arxiv_api.fetch_by_ids(sorted(mapping), source="notion")
    for p in papers:
        p.domains = mapping.get(p.arxiv_id, [])
    return ingest_papers(papers, {p.arxiv_id for p in papers}, store, job="notion-papers", **kw)


def daily(
    day: date,
    store: Store | None = None,
    llm: Any | None = None,
    top: int | None = None,
    tldr: bool = True,
    **kw: Any,
) -> IngestReport:
    store = store or get_store()
    top = settings.daily_fulltext_top if top is None else top
    papers = hf_daily.fetch_day(day)  # trié par votes décroissants
    rep = ingest_papers(papers, {p.arxiv_id for p in papers[:top]}, store, job="daily", **kw)
    if tldr:
        _add_tldrs(store, papers[:TLDR_PER_DAY], _llm_or_none(llm))
    return rep


def backfill(
    days: int = 90, store: Store | None = None, llm: Any | None = None, **kw: Any
) -> IngestReport:
    store = store or get_store()
    rep = IngestReport(job=f"backfill-{days}")
    today = date.today()
    for i in range(1, days + 1):
        day = today - timedelta(days=i)
        try:
            r = daily(
                day, store=store, llm=llm, top=settings.backfill_fulltext_top, tldr=i <= 7, **kw
            )
        except Exception as e:  # noqa: BLE001 — un jour en échec ne bloque pas le backfill
            log.warning("Backfill %s : %s", day, e)
            continue
        rep.merge(r)
        log.info("Backfill %s : %d indexés, %d échecs", day, r.indexed, len(r.failed))
    return rep


def digest(store: Store | None = None, llm: Any | None = None, force: bool = False) -> IngestReport:
    store = store or get_store()
    week = date.today().isocalendar()
    week_id = f"{week.year}-W{week.week:02d}"
    current = store.get_meta("digest:latest")
    if current and current.get("week") == week_id and not force:
        return IngestReport(job="digest", skipped=1)
    llm = _llm_or_none(llm)
    papers = store.recent_papers(days=7, limit=12)
    if llm is None or not papers:
        return IngestReport(job="digest", skipped=1)
    listing = "\n\n".join(
        f"[{i}] {p.title} ({p.upvotes or 0} votes)\n{p.abstract[:900]}"
        for i, p in enumerate(papers, 1)
    )
    try:
        summary = llm.complete(
            [{"role": "system", "content": DIGEST_PROMPT}, {"role": "user", "content": listing}],
            max_tokens=1200,
        )
    except LLMError as e:
        return IngestReport(job="digest", attempted=1, failed=[("digest", str(e))])
    store.set_meta(
        "digest:latest",
        {
            "week": week_id,
            "generated": date.today().isoformat(),
            "summary_md": summary,
            "papers": [p.model_dump(mode="json") for p in papers],
        },
    )
    return IngestReport(job="digest", attempted=1, indexed=1)


def prune(months: int = 12, store: Store | None = None) -> IngestReport:
    store = store or get_store()
    before = date.today() - timedelta(days=round(months * 30.4))
    removed = store.delete_old_news(before=before, keep=set(all_key_papers()))
    log.info("Purge : %d papiers d'actualité supprimés", removed)
    return IngestReport(job="prune", indexed=removed)


def run(name: str, day: date | None = None, days: int | None = None) -> IngestReport:
    """Point d'entrée du CLI."""
    if name == "foundations":
        return foundations()
    if name == "notion-papers":
        return notion_papers()
    if name == "daily":
        rep = daily(day or date.today() - timedelta(days=1))
        rep.merge(digest())  # la lettre hebdo se régénère au premier run de la semaine
        rep.job = "daily"
        return rep
    if name == "backfill":
        return backfill(days or 90)
    if name == "digest":
        return digest(force=True)
    if name == "prune":
        return prune()
    raise ValueError(f"job inconnu : {name}")
