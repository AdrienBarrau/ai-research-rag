from datetime import date

import pytest

from ai_rag.models import PaperMeta, canonical_id


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("2312.00752v2", "2312.00752"),
        ("2312.00752", "2312.00752"),
        ("http://arxiv.org/abs/1810.04805v1", "1810.04805"),
        ("https://arxiv.org/pdf/2103.00020v1", "2103.00020"),
        ("hep-th/9901001v1", "hep-th/9901001"),
        ("arXiv:2002.05709", "2002.05709"),
    ],
)
def test_canonical_id(raw: str, expected: str) -> None:
    assert canonical_id(raw) == expected


def test_paper_meta_canonicalizes_id_and_builds_urls() -> None:
    p = PaperMeta(arxiv_id="2312.00752v2", title="Mamba", published=date(2023, 12, 1))
    assert p.arxiv_id == "2312.00752"
    assert p.abs_url == "https://arxiv.org/abs/2312.00752"
    assert p.pdf_url == "https://arxiv.org/pdf/2312.00752"


def test_settings_local_mode_when_no_url(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("QDRANT_URL", raising=False)
    from ai_rag.config import Settings

    s = Settings(_env_file=None)
    assert s.qdrant_url == ""
    assert s.chunk_chars == 1400
