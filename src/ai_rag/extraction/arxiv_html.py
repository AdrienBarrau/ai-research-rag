"""Version HTML d'arXiv (LaTeXML) → sections structurées, maths en LaTeX."""

from __future__ import annotations

import re

from bs4 import BeautifulSoup, NavigableString, Tag

from ai_rag.models import Section
from ai_rag.sources import http

PARA = "\u2029"  # séparateur de paragraphes interne
_SECTION_CLASSES = {"ltx_section", "ltx_subsection", "ltx_subsubsection"}
_DROP_CLASSES = [
    "ltx_bibliography",
    "ltx_note",
    "ltx_tag_item",
    "ltx_tag_equation",
    "ltx_tag_equationgroup",
    "ltx_eqn_eqno",
    "ltx_authors",
    "ltx_page_footer",
    "ltx_dates",
    "ltx_acknowledgement",
    "ltx_acknowledgements",
]
_SKIP_TITLES = {"acknowledgements", "acknowledgments", "acknowledgement", "references"}


def fetch_html(arxiv_id: str) -> str | None:
    r = http.get(f"https://arxiv.org/html/{arxiv_id}", timeout=60)
    if r.status_code != 200 or "ltx_document" not in r.text:
        return None
    return r.text


def _clean(text: str) -> str:
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\s+([,.;:)\]])", r"\1", text)
    text = re.sub(r"([(\[])\s+", r"\1", text)
    return text.strip()


def _prepare(soup: BeautifulSoup) -> None:
    for t in soup.find_all(["script", "style", "nav", "header", "footer", "button"]):
        t.decompose()
    for cls in _DROP_CLASSES:
        for t in soup.find_all(class_=cls):
            t.decompose()
    # équations affichées → $$...$$ (une table LaTeXML par équation ou groupe)
    for eq in soup.find_all(class_=["ltx_equation", "ltx_equationgroup"]):
        if not isinstance(eq, Tag) or eq.find_parent(class_=["ltx_equation", "ltx_equationgroup"]):
            continue
        parts = [m.get("alttext", "") for m in eq.find_all("math")]
        eq.replace_with(NavigableString(f"{PARA}$$ {' '.join(p for p in parts if p)} $${PARA}"))
    # maths en ligne → $...$
    for m in soup.find_all("math"):
        m.replace_with(NavigableString(f" ${m.get('alttext', '')}$ "))
    # figures et tables : on ne garde que la légende
    for fig in soup.find_all("figure"):
        cap = fig.find("figcaption")
        txt = _clean(cap.get_text(" ")) if cap else ""
        fig.replace_with(NavigableString(f"{PARA}{txt}{PARA}" if txt else ""))
    for p in soup.find_all(class_=["ltx_p", "ltx_title_paragraph"]):
        p.insert_before(NavigableString(PARA))
        p.insert_after(NavigableString(PARA))


def _title(sec: Tag) -> str:
    h = sec.find(["h2", "h3", "h4"], class_="ltx_title", recursive=False)
    if h is None:
        return ""
    for tag in h.find_all(class_="ltx_tag"):
        tag.decompose()
    return _clean(h.get_text(" "))


def _own_text(sec: Tag) -> str:
    blocks: list[str] = []
    for child in sec.children:
        if isinstance(child, Tag):
            if _SECTION_CLASSES & set(child.get("class", [])):
                continue
            if child.name in {"h2", "h3", "h4"}:
                continue
            raw = child.get_text(" ")
        else:
            raw = str(child)
        blocks.extend(_clean(b) for b in raw.split(PARA))
    return "\n\n".join(b for b in blocks if b)


def parse_sections(html: str) -> list[Section]:
    soup = BeautifulSoup(html, "lxml")
    article = soup.find("article") or soup.find(class_="ltx_document")
    if article is None:
        return []
    _prepare(soup)
    out: list[Section] = []
    abstract = article.find(class_="ltx_abstract")
    if abstract is not None:
        for h in abstract.find_all(class_="ltx_title"):
            h.decompose()
        text = "\n\n".join(b for b in (_clean(x) for x in abstract.get_text(" ").split(PARA)) if b)
        if text:
            out.append(Section(title="Abstract", text=text))
    for sec in article.find_all("section"):
        if not _SECTION_CLASSES & set(sec.get("class", [])):
            continue
        title = _title(sec)
        if title.lower() in _SKIP_TITLES:
            continue
        text = _own_text(sec)
        if title and text:
            out.append(Section(title=title, text=text))
    return out
