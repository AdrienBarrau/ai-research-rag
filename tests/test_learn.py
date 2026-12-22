import copy
import json

import pytest
from fakes import FakeLLM
from pydantic import ValidationError

from ai_rag.config import settings
from ai_rag.learn import content, generate, grade, tutor
from ai_rag.learn.schema import NotionContent
from ai_rag.llm import LLMError

EXAMPLE = {
    "id": "react",
    "domain": "agents",
    "title": "ReAct — raisonner et agir",
    "status": "reviewed",
    "level": "intermediaire",
    "minutes": 12,
    "summary": "Entrelacer pensées et actions.",
    "sheet": {
        "intuition_md": "Un agent qui pense à voix haute.",
        "formalism_md": "$a_t \\sim \\pi(a \\mid c_t)$",
        "example_md": "Thought: ...\nAction: search[...]",
        "pitfalls": ["Boucles infinies"],
        "connections": [{"id": "tool-use", "why": "ReAct appelle des outils"}],
        "papers": [{"arxiv_id": "2210.03629", "title": "ReAct", "year": 2022, "why": "Le papier"}],
    },
    "flashcards": [{"front_md": f"Q{i}", "back_md": f"R{i}"} for i in range(8)],
    "quiz": [
        {
            "question_md": f"Q{i}",
            "choices": ["a", "b", "c", "d"],
            "answer": 1,
            "explanation_md": "car",
        }
        for i in range(5)
    ],
    "open_questions": [
        {
            "question_md": "Explique ReAct.",
            "rubric": ["pensée", "action", "observation"],
            "model_answer_md": "...",
        }
        for _ in range(2)
    ],
}


@pytest.fixture()
def content_dir(tmp_path, monkeypatch):
    (tmp_path / "notions").mkdir()
    (tmp_path / "curriculum.yaml").write_text(
        (settings.content_dir / "curriculum.yaml").read_text(encoding="utf-8"), encoding="utf-8"
    )
    monkeypatch.setattr(settings, "content_dir", tmp_path)
    return tmp_path


def _write(content_dir, data) -> None:
    (content_dir / "notions" / f"{data['id']}.json").write_text(json.dumps(data), encoding="utf-8")


def test_example_validates() -> None:
    n = NotionContent.model_validate(EXAMPLE)
    assert n.quiz[0].choices[1] == "b"


def test_quiz_needs_four_choices() -> None:
    bad = copy.deepcopy(EXAMPLE)
    bad["quiz"][0]["choices"] = ["a", "b", "c"]
    with pytest.raises(ValidationError):
        NotionContent.model_validate(bad)


def test_answer_index_in_range() -> None:
    bad = copy.deepcopy(EXAMPLE)
    bad["quiz"][0]["answer"] = 4
    with pytest.raises(ValidationError):
        NotionContent.model_validate(bad)


def test_load_notion(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    assert content.load_notion("react").title.startswith("ReAct")
    assert content.load_notion("absent") is None


def test_grade_clamps_score_and_returns_missing(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    llm = FakeLLM(json_reply={"score": 9, "verdict_md": "Bien", "missing": ["observation"]})
    g = grade.grade("react", 0, "On pense puis on agit.", llm)
    assert g.score == 4
    assert g.missing == ["observation"]
    assert "observation" in json.dumps(llm.calls[0], ensure_ascii=False)


def test_grade_unknown_question_raises(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    with pytest.raises(KeyError):
        grade.grade("react", 5, "x", FakeLLM())


class FakePipeline:
    def __init__(self):
        self.kwargs = None

    def retrieve(self, question, **kw):
        self.kwargs = kw
        return []


def test_tutor_scopes_retrieval_to_key_papers(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    pipe = FakePipeline()
    llm = FakeLLM(text="Bonne question !")
    events = list(
        tutor.stream("react", [{"role": "user", "content": "Pourquoi ReAct ?"}], True, pipe, llm)
    )
    assert pipe.kwargs["arxiv_ids"] == ["2210.03629"]
    assert events[-1] == {"type": "done"}
    system = llm.calls[0][0]["content"]
    assert "socratique" in system.lower() and "Un agent qui pense à voix haute." in system


def test_tutor_unknown_notion_emits_error(content_dir) -> None:
    events = list(
        tutor.stream("nope", [{"role": "user", "content": "?"}], False, FakePipeline(), FakeLLM())
    )
    assert events == [{"type": "error", "message": "Notion inconnue : nope"}]


def test_generator_refuses_to_overwrite_reviewed(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    with pytest.raises(generate.ReviewedContentError):
        generate.generate_notion("react", FakeLLM(json_reply=EXAMPLE), force=True)


def test_generator_writes_draft_with_forced_identity(content_dir) -> None:
    _write(content_dir, EXAMPLE)  # sert de référence few-shot
    reply = copy.deepcopy(EXAMPLE) | {
        "id": "whatever",
        "domain": "x",
        "status": "reviewed",
        "title": "Utilisation d'outils",
    }
    out = generate.generate_notion("tool-use", FakeLLM(json_reply=reply))
    assert out.id == "tool-use" and out.domain == "agents" and out.status == "draft"
    saved = json.loads((content_dir / "notions" / "tool-use.json").read_text(encoding="utf-8"))
    assert saved["status"] == "draft"


def test_generator_invalid_output_writes_nothing(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    llm = FakeLLM(json_reply={"title": "incomplet"})
    with pytest.raises(LLMError):
        generate.generate_notion("tool-use", llm)
    assert len(llm.calls) == 2  # un essai + un retry
    assert not (content_dir / "notions" / "tool-use.json").exists()


@pytest.mark.parametrize("bad", ["../curriculum", "..\\secret", "a/b", "React", "x.json", ""])
def test_load_notion_rejects_unsafe_ids(content_dir, bad) -> None:
    (content_dir / "secret.json").write_text(json.dumps(EXAMPLE), encoding="utf-8")
    assert content.load_notion(bad) is None


def test_generator_asks_for_a_large_token_budget(content_dir) -> None:
    _write(content_dir, EXAMPLE)
    seen: dict = {}

    class Spy(FakeLLM):
        def complete_json(self, messages, model=None, max_tokens=4000):
            seen["max_tokens"] = max_tokens
            return super().complete_json(messages, model)

    generate.generate_notion("tool-use", Spy(json_reply=copy.deepcopy(EXAMPLE)))
    assert seen["max_tokens"] >= 8000


def test_complete_json_forwards_max_tokens() -> None:
    from types import SimpleNamespace

    from ai_rag.llm import LLM

    kw_seen: dict = {}

    def create(**kw):
        kw_seen.update(kw)
        msg = SimpleNamespace(content='{"ok": 1}')
        return SimpleNamespace(choices=[SimpleNamespace(message=msg)])

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    assert LLM(client).complete_json([], max_tokens=9000) == {"ok": 1}
    assert kw_seen["max_tokens"] == 9000
