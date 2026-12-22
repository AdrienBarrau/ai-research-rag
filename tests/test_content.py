import re

import pytest

from ai_rag.curriculum import load_curriculum, notion_index
from ai_rag.learn.content import list_notions, load_notion

REVIEWED_DOMAINS = ["agents", "self-supervised", "deep-learning", "optimization", "transformers", "llm", "alignment", "retrieval", "vision", "generative", "reinforcement-learning", "multimodal"]
ARXIV_RE = re.compile(r"^\d{4}\.\d{4,5}$")


def _reviewed_ids() -> list[str]:
    return [n.id for d in load_curriculum() if d.id in REVIEWED_DOMAINS for n in d.notions]


@pytest.mark.parametrize("notion_id", _reviewed_ids())
def test_reviewed_notion_exists_and_is_valid(notion_id: str) -> None:
    n = load_notion(notion_id)
    assert n is not None, f"fichier manquant : content/notions/{notion_id}.json"
    assert n.status == "reviewed"
    domain, ref = notion_index()[notion_id]
    assert n.domain == domain.id and n.title == ref.title
    known = set(notion_index())
    for c in n.sheet.connections:
        assert c.id in known, f"{notion_id}: lien vers notion inconnue {c.id}"
    for p in n.sheet.papers:
        assert ARXIV_RE.match(p.arxiv_id)
    assert set(ref.key_papers) <= {p.arxiv_id for p in n.sheet.papers}


def test_quiz_answers_are_spread() -> None:
    """Les bonnes réponses ne sont pas toujours au même index (biais de position)."""
    for n in list_notions():
        if n.status == "reviewed":
            assert len({q.answer for q in n.quiz}) >= 3, n.id


def test_all_content_files_match_curriculum() -> None:
    known = set(notion_index())
    for n in list_notions():
        assert n.id in known
