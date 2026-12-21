from datetime import date

import pymupdf as fitz
import pytest
from conftest import FIXTURES

from ai_rag import extraction
from ai_rag.extraction import ExtractionError, arxiv_html, chunker, pdf
from ai_rag.models import PaperMeta, Section

META = PaperMeta(arxiv_id="2312.00752", title="Mamba", published=date(2023, 12, 1))


@pytest.fixture(scope="module")
def sections() -> list[Section]:
    return arxiv_html.parse_sections((FIXTURES / "arxiv_mamba.html").read_text("utf-8"))


def test_html_section_titles(sections: list[Section]) -> None:
    titles = [s.title for s in sections]
    assert titles[:4] == [
        "Abstract",
        "Introduction",
        "State Space Models",
        "Selective State Space Models",
    ]
    assert any(
        "Selection as a Means of Compression" in s.title for s in sections
    )  # sous-section 3.x


def test_html_excludes_bibliography(sections: list[Section]) -> None:
    assert not any(s.title.lower() in {"references", "bibliography"} for s in sections)
    full = " ".join(s.text for s in sections)
    assert "Advances in Neural Information Processing Systems" not in full


def test_html_keeps_math_as_latex(sections: list[Section]) -> None:
    ssm = next(s for s in sections if s.title == "State Space Models")
    assert "$" in ssm.text
    assert "$$" in " ".join(s.text for s in sections)


def test_html_returns_empty_for_non_latexml_page() -> None:
    assert arxiv_html.parse_sections("<html><body>No HTML for this paper</body></html>") == []


def test_chunks_bounded_and_single_section(sections: list[Section]) -> None:
    from ai_rag.config import settings

    chunks = chunker.chunk_paper(META, sections)
    assert len(chunks) > 5
    assert all(len(c.text) <= 1.3 * settings.chunk_chars for c in chunks)
    titles = {i: s.title for i, s in enumerate(sections)}
    assert all(c.section == titles[c.section_idx] for c in chunks)
    assert all(c.embed_text.startswith(f"Mamba — {c.section}") for c in chunks)


def test_chunk_ids_deterministic(sections: list[Section]) -> None:
    a = [c.id for c in chunker.chunk_paper(META, sections)]
    b = [c.id for c in chunker.chunk_paper(META, sections)]
    assert a == b and len(set(a)) == len(a)


def test_chunker_overlaps_consecutive_chunks() -> None:
    long = Section(title="Body", text=" ".join(f"Sentence number {i} is here." for i in range(400)))
    chunks = chunker.chunk_paper(META, [long])
    assert len(chunks) >= 3
    tail = chunks[0].text[-60:]
    assert tail.split(" ", 1)[1][:30] in chunks[1].text


def _make_pdf() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), "1 Introduction", fontsize=14)
    page.insert_text((72, 100), "We study contrastive learning of representations.", fontsize=11)
    page.insert_text((72, 140), "2 Method", fontsize=14)
    page.insert_text((72, 168), "Our method maximizes agreement between views.", fontsize=11)
    page.insert_text((72, 210), "References", fontsize=14)
    page.insert_text((72, 238), "[1] Some cited paper, 2019.", fontsize=11)
    return doc.tobytes()


def test_pdf_sections_and_references_cut() -> None:
    secs = pdf.extract_sections(_make_pdf())
    assert [s.title for s in secs] == ["Introduction", "Method"]
    assert "cited paper" not in " ".join(s.text for s in secs)


def test_extract_falls_back_to_pdf(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(arxiv_html, "fetch_html", lambda _id: None)
    monkeypatch.setattr(pdf, "fetch_pdf", lambda _id: _make_pdf())
    secs = extraction.extract(META)
    assert secs[0].title == "Abstract" or secs[0].title == "Introduction"
    assert any("agreement between views" in s.text for s in secs)


def test_extract_raises_when_everything_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(arxiv_html, "fetch_html", lambda _id: None)

    def boom(_id: str) -> bytes:
        raise RuntimeError("404")

    monkeypatch.setattr(pdf, "fetch_pdf", boom)
    with pytest.raises(ExtractionError):
        extraction.extract(META)


def test_html_drops_list_bullets(sections: list[Section]) -> None:
    blocks = [b for s in sections for b in s.text.split("\n\n")]
    assert "•" not in blocks
    assert not any(b.startswith("• ") for b in blocks)
