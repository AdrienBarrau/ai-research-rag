"""Extraction du texte des papiers : HTML arXiv d'abord, PDF en secours."""

from __future__ import annotations

import logging

from ai_rag.extraction import arxiv_html, pdf
from ai_rag.models import PaperMeta, Section

log = logging.getLogger(__name__)


class ExtractionError(RuntimeError):
    pass


def extract(meta: PaperMeta) -> list[Section]:
    sections: list[Section] = []
    try:
        html = arxiv_html.fetch_html(meta.arxiv_id)
        if html:
            sections = arxiv_html.parse_sections(html)
    except Exception as e:  # noqa: BLE001 — on tente le PDF
        log.warning("HTML arXiv indisponible pour %s : %s", meta.arxiv_id, e)
    if not sections:
        try:
            sections = pdf.extract_sections(pdf.fetch_pdf(meta.arxiv_id))
        except Exception as e:
            raise ExtractionError(f"{meta.arxiv_id}: ni HTML ni PDF exploitable ({e})") from e
    if not sections:
        raise ExtractionError(f"{meta.arxiv_id}: aucun texte extrait")
    if meta.abstract and sections[0].title != "Abstract":
        sections.insert(0, Section(title="Abstract", text=meta.abstract))
    return sections
