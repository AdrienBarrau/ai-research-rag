"""Fallback PDF (PyMuPDF) quand la version HTML n'existe pas."""

from __future__ import annotations

import re
from collections import Counter

import pymupdf as fitz

from ai_rag.models import Section
from ai_rag.sources import http

_HEADING = re.compile(r"^(\d+(?:\.\d+)*)\.?\s+([A-Z][^\n]{1,80})$")
_REFS = re.compile(r"^(references|bibliography)\s*$", re.IGNORECASE)


def fetch_pdf(arxiv_id: str) -> bytes:
    r = http.get(f"https://arxiv.org/pdf/{arxiv_id}", timeout=90)
    r.raise_for_status()
    return r.content


def _lines(pdf_bytes: bytes) -> list[str]:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages = [[ln.strip() for ln in p.get_text("text").splitlines() if ln.strip()] for p in doc]
    # en-têtes / pieds de page répétés sur au moins la moitié des pages
    repeated: set[str] = set()
    if len(pages) >= 3:
        counts = Counter(ln for p in pages for ln in set(p))
        repeated = {ln for ln, c in counts.items() if c >= len(pages) / 2 and len(ln) < 80}
    return [ln for p in pages for ln in p if ln not in repeated and not ln.isdigit()]


def extract_sections(pdf_bytes: bytes) -> list[Section]:
    sections: list[Section] = []
    title, buf = "Body", []

    def flush() -> None:
        text = re.sub(r"-\n(?=[a-z])", "", "\n".join(buf))
        text = re.sub(r"\s+", " ", text).strip()
        if text:
            sections.append(Section(title=title, text=text))

    for ln in _lines(pdf_bytes):
        if _REFS.match(ln):
            break
        m = _HEADING.match(ln)
        if m:
            flush()
            title, buf = m.group(2).strip(), []
        else:
            buf.append(ln)
    flush()
    return sections
