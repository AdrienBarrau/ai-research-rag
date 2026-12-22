from datetime import date, timedelta

import pytest
from fakes import DIM, FakeDense, FakeLLM, FakeSparse
from qdrant_client import QdrantClient

from ai_rag.index.store import Store
from ai_rag.ingest.pipeline import ingest_papers
from ai_rag.llm import LLMError
from ai_rag.models import PaperMeta, ScoredChunk, Section
from ai_rag.rag import answer, planner
from ai_rag.rag.pipeline import ResearchPipeline

TODAY = date.today()


class FakeReranker:
    """Score = proportion des mots de la requête présents dans le chunk."""

    def rerank(self, query: str, items: list[ScoredChunk], top_k: int) -> list[ScoredChunk]:
        words = set(query.lower().split())
        for it in items:
            text = it.chunk.text.lower()
            it.score = sum(w in text for w in words) / max(len(words), 1)
        return sorted(items, key=lambda x: x.score, reverse=True)[:top_k]


@pytest.fixture()
def store() -> Store:
    s = Store(QdrantClient(":memory:"), dim=DIM)
    s.ensure_collections()
    return s


def _fill(store: Store, n_papers: int = 3, sections_per_paper: int = 5) -> None:
    papers = [
        PaperMeta(
            arxiv_id=f"2401.{i:05d}",
            title=f"Contrastive paper {i}",
            abstract="contrastive",
            published=TODAY - timedelta(days=3),
        )
        for i in range(n_papers)
    ]

    def extract(meta: PaperMeta) -> list[Section]:
        return [
            Section(title=f"S{j}", text=f"contrastive learning infonce loss variant {j}")
            for j in range(sections_per_paper)
        ]

    ingest_papers(
        papers,
        {p.arxiv_id for p in papers},
        store,
        dense=FakeDense(),
        sparse=FakeSparse(),
        extract_fn=extract,
    )


def _pipe(store, llm=None, live=None, reranker=None):
    return ResearchPipeline(
        store=store,
        llm=llm or FakeLLM(),
        reranker=reranker,
        dense=FakeDense(),
        sparse=FakeSparse(),
        live_fn=live or (lambda q, k=4: []),
    )


# ---------------------------------------------------------------- planner
def test_planner_parses_queries_and_week() -> None:
    llm = FakeLLM(
        json_reply={"queries": ["a", "b"], "since": "week", "domains": ["agents", "nope"]}
    )
    plan = planner.plan("Quoi de neuf ?", llm)
    assert plan.queries == ["a", "b"]
    assert plan.since == TODAY - timedelta(days=7)
    assert plan.domains == ["agents"]


def test_planner_year_string() -> None:
    plan = planner.plan("q", FakeLLM(json_reply={"queries": ["x"], "since": "2024"}))
    assert plan.since == date(2024, 1, 1)


def test_planner_falls_back_on_error() -> None:
    plan = planner.plan("Qu'est-ce que DPO ?", FakeLLM(fail=LLMError("json")))
    assert plan.queries == ["Qu'est-ce que DPO ?"] and plan.since is None and plan.domains == []


# ---------------------------------------------------------------- retrieval
def test_deep_caps_three_chunks_per_paper(store: Store) -> None:
    _fill(store, n_papers=3, sections_per_paper=6)
    llm = FakeLLM(json_reply={"queries": ["contrastive infonce loss"]})
    res = _pipe(store, llm, reranker=FakeReranker()).retrieve(
        "contrastive infonce loss", mode="deep"
    )
    per_paper: dict[str, int] = {}
    for r in res:
        per_paper[r.chunk.arxiv_id] = per_paper.get(r.chunk.arxiv_id, 0) + 1
    assert max(per_paper.values()) <= 3
    assert len(res) == 8


def test_fast_returns_six_without_llm(store: Store) -> None:
    _fill(store)
    llm = FakeLLM()
    res = _pipe(store, llm).retrieve("contrastive learning", mode="fast")
    assert 1 <= len(res) <= 6
    assert llm.calls == []


def test_low_score_triggers_live(store: Store) -> None:
    _fill(store)
    live_item = PaperMeta(
        arxiv_id="2612.00001",
        title="Brand new",
        abstract="quantum agents",
        published=TODAY,
        source="live",
    )
    calls = []

    def live(q, k=4):
        calls.append(q)
        from ai_rag.rag.live import to_scored

        return [to_scored(live_item)]

    llm = FakeLLM(json_reply={"queries": ["quantum agents"]})
    res = _pipe(store, llm, live=live, reranker=FakeReranker()).retrieve(
        "quantum agents", mode="deep"
    )
    assert calls == ["quantum agents"]
    assert any(r.live and r.chunk.arxiv_id == "2612.00001" for r in res)


# ---------------------------------------------------------------- streaming
def test_stream_empty_base_says_so_without_llm(store: Store) -> None:
    llm = FakeLLM(json_reply={"queries": ["anything"]})
    events = list(_pipe(store, llm).stream("Question hors corpus ?", mode="deep"))
    assert events[0] == {"type": "sources", "items": []}
    assert events[1] == {"type": "token", "text": answer.NO_SOURCES_MESSAGE}
    assert events[-1] == {"type": "done"}
    assert len(llm.calls) == 1  # seulement le planner, pas de génération


def test_stream_sources_before_tokens(store: Store) -> None:
    _fill(store)
    llm = FakeLLM(json_reply={"queries": ["contrastive"]}, text="InfoNCE est une perte [1].")
    events = list(_pipe(store, llm).stream("contrastive", mode="deep"))
    types = [e["type"] for e in events]
    assert types[0] == "sources" and types[-1] == "done"
    assert types.index("sources") < types.index("token")
    src = events[0]["items"][0]
    assert {"n", "arxiv_id", "title", "section", "text", "url", "live", "published"} <= set(src)
    assert src["n"] == 1


def test_stream_rate_limit_emits_readable_error(store: Store) -> None:
    _fill(store)

    class RateLimited(FakeLLM):
        def stream(self, messages, model=None, max_tokens=1500):
            raise LLMError(
                "Le modèle est très sollicité (limite de débit). Réessaie dans une minute."
            )

    llm = RateLimited(json_reply={"queries": ["contrastive"]})
    events = list(_pipe(store, llm).stream("contrastive", mode="deep"))
    assert events[-1]["type"] == "error"
    assert "limite de débit" in events[-1]["message"]


def test_build_messages_numbers_sources_and_keeps_history(store: Store) -> None:
    _fill(store, n_papers=1, sections_per_paper=2)
    srcs = _pipe(store).retrieve("contrastive", mode="fast")
    msgs = answer.build_messages(
        "Q ?",
        srcs,
        history=[{"role": "user", "content": "avant"}, {"role": "assistant", "content": "réponse"}],
    )
    assert msgs[0]["role"] == "system" and "[n]" in msgs[0]["content"]
    assert msgs[1]["content"] == "avant"
    assert "[1]" in msgs[-1]["content"] and msgs[-1]["content"].endswith("Q ?")


def test_deep_reranks_at_most_rerank_candidates(store: Store, monkeypatch) -> None:
    """Sur CPU (HF Spaces), RERANK_CANDIDATES borne le coût du cross-encoder."""
    from ai_rag.config import settings

    _fill(store, n_papers=6, sections_per_paper=6)
    seen: list[int] = []

    class CountingReranker(FakeReranker):
        def rerank(self, query, items, top_k):
            seen.append(len(items))
            return super().rerank(query, items, top_k)

    monkeypatch.setattr(settings, "rerank_candidates", 12)
    llm = FakeLLM(json_reply={"queries": ["contrastive infonce loss"]})
    _pipe(store, llm, reranker=CountingReranker()).retrieve("contrastive infonce loss", mode="deep")
    assert seen and seen[0] <= 12


def test_stream_hides_internal_error_details(store: Store) -> None:
    pipe = _pipe(store)

    def boom(*a, **k):
        raise RuntimeError("qdrant at 10.0.0.3:6333 secret-internals")

    pipe.retrieve = boom
    events = list(pipe.stream("contrastive", mode="fast"))
    assert events[-1]["type"] == "error"
    assert "secret-internals" not in events[-1]["message"]


HISTORY = [
    {"role": "user", "content": "Qu'est-ce que SimCLR ?"},
    {"role": "assistant", "content": "SimCLR est une méthode contrastive [1]."},
]


def test_planner_sees_previous_turns() -> None:
    llm = FakeLLM(json_reply={"queries": ["BYOL vs SimCLR"]})
    planner.plan("Et par rapport à BYOL ?", llm, history=HISTORY)
    prompt = llm.calls[0][-1]["content"]
    assert "SimCLR" in prompt and "BYOL" in prompt


def test_planner_fallback_keeps_previous_question() -> None:
    plan = planner.plan("Et BYOL ?", FakeLLM(fail=LLMError("x")), history=HISTORY)
    assert "SimCLR" in plan.queries[0] and "BYOL" in plan.queries[0]


def test_fast_followup_searches_with_previous_question(store: Store) -> None:
    pipe = _pipe(store)
    seen: list[list[str]] = []
    pipe._search = lambda queries, limit, **f: seen.append(queries) or []
    list(pipe.stream("Et BYOL ?", mode="fast", history=HISTORY))
    assert "SimCLR" in seen[0][0] and "BYOL" in seen[0][0]
