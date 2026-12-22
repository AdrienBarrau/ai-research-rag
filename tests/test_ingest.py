from datetime import date, timedelta

import pytest
from fakes import DIM, FakeDense, FakeLLM, FakeSparse
from qdrant_client import QdrantClient

from ai_rag import llm as llm_mod
from ai_rag.config import settings
from ai_rag.extraction import ExtractionError
from ai_rag.index.store import Store
from ai_rag.ingest import jobs
from ai_rag.ingest.__main__ import main as cli_main
from ai_rag.ingest.pipeline import IngestReport, ingest_papers
from ai_rag.models import PaperMeta, Section

TODAY = date.today()


@pytest.fixture()
def store() -> Store:
    s = Store(QdrantClient(":memory:"), dim=DIM)
    s.ensure_collections()
    return s


def _papers(n: int, upvotes: bool = False) -> list[PaperMeta]:
    return [
        PaperMeta(
            arxiv_id=f"2412.{i:05d}",
            title=f"Paper {i}",
            abstract=f"Abstract of paper {i} about learning.",
            published=TODAY - timedelta(days=1),
            upvotes=(100 - i) if upvotes else None,
            source="daily",
        )
        for i in range(n)
    ]


def ok_extract(meta: PaperMeta) -> list[Section]:
    return [Section(title="Intro", text=f"Body of {meta.title}. " * 20)]


def _ingest(store, papers, full, extract=ok_extract):
    return ingest_papers(
        papers, full, store, dense=FakeDense(), sparse=FakeSparse(), extract_fn=extract
    )


def test_abstract_for_all_chunks_only_for_fulltext(store: Store) -> None:
    papers = _papers(10)
    rep = _ingest(store, papers, {p.arxiv_id for p in papers[:3]})
    assert rep.indexed == 10 and not rep.failed
    counts = store.counts()
    assert counts["papers"] == 10
    assert counts["chunks"] > 0
    assert store.paper_status(papers[0].arxiv_id) == "fulltext"
    assert store.paper_status(papers[5].arxiv_id) == "abstract"


def test_rerun_skips_everything(store: Store) -> None:
    papers = _papers(10)
    full = {papers[0].arxiv_id}
    _ingest(store, papers, full)
    rep = _ingest(store, papers, full)
    assert rep.skipped == 10 and rep.attempted == 0


def test_abstract_paper_is_promoted_to_fulltext(store: Store) -> None:
    papers = _papers(2)
    _ingest(store, papers, set())
    rep = _ingest(store, papers, {papers[1].arxiv_id})
    assert rep.attempted == 1 and rep.skipped == 1
    assert store.paper_status(papers[1].arxiv_id) == "fulltext"


def test_failures_counted_and_not_silently_indexed(store: Store) -> None:
    papers = _papers(10)
    bad = {p.arxiv_id for p in papers[:3]}

    def flaky(meta: PaperMeta) -> list[Section]:
        if meta.arxiv_id in bad:
            raise ExtractionError("boom")
        return ok_extract(meta)

    rep = _ingest(store, papers, {p.arxiv_id for p in papers}, extract=flaky)
    assert rep.failure_rate == pytest.approx(0.3)
    assert {i for i, _ in rep.failed} == bad
    # le résumé reste indexé, mais pas comme texte intégral : il sera retenté
    assert store.paper_status(papers[0].arxiv_id) == "abstract"
    assert "boom" in rep.to_markdown()


def test_embedding_error_indexes_nothing(store: Store) -> None:
    class Broken(FakeDense):
        def embed(self, texts):
            raise RuntimeError("cuda oom")

    papers = _papers(1)
    rep = ingest_papers(
        papers, set(), store, dense=Broken(), sparse=FakeSparse(), extract_fn=ok_extract
    )
    assert rep.failure_rate == 1.0
    assert store.counts()["papers"] == 0


def test_daily_fulltext_top_by_upvotes_and_tldr(store, monkeypatch) -> None:
    papers = _papers(6, upvotes=True)
    monkeypatch.setattr(jobs.hf_daily, "fetch_day", lambda day: papers)
    llm = FakeLLM(text="Un résumé en une phrase.")
    rep = jobs.daily(
        TODAY,
        store=store,
        llm=llm,
        top=2,
        dense=FakeDense(),
        sparse=FakeSparse(),
        extract_fn=ok_extract,
    )
    assert rep.indexed == 6
    assert [store.paper_status(p.arxiv_id) for p in papers[:3]] == [
        "fulltext",
        "fulltext",
        "abstract",
    ]
    assert store.get_paper(papers[0].arxiv_id).tldr_fr == "Un résumé en une phrase."


def test_news_papers_are_all_read_in_full_by_default() -> None:
    # Un résumé seul donne peu de matière au RAG : tout papier du jour est lu en entier.
    from ai_rag.config import Settings

    s = Settings(_env_file=None)
    assert s.daily_fulltext_top >= 100 and s.backfill_fulltext_top >= 100


def test_foundations_fetch_many_papers_per_domain(store, monkeypatch) -> None:
    asked: list[int] = []

    def top_cited(query, n):
        asked.append(n)
        return []

    monkeypatch.setattr(jobs.openalex, "top_cited", top_cited)
    monkeypatch.setattr(jobs.arxiv_api, "fetch_by_ids", lambda ids, source: [])
    jobs.foundations(store=store, dense=FakeDense(), sparse=FakeSparse(), extract_fn=ok_extract)
    assert asked and set(asked) == {settings.foundations_per_domain}
    assert settings.foundations_per_domain >= 200


def test_daily_without_llm_still_indexes(store, monkeypatch) -> None:
    papers = _papers(3, upvotes=True)
    monkeypatch.setattr(jobs.hf_daily, "fetch_day", lambda day: papers)
    llm = FakeLLM(fail=llm_mod.LLMError("rate limit"))
    rep = jobs.daily(
        TODAY,
        store=store,
        llm=llm,
        top=1,
        dense=FakeDense(),
        sparse=FakeSparse(),
        extract_fn=ok_extract,
    )
    assert rep.indexed == 3 and not rep.failed
    assert store.get_paper(papers[0].arxiv_id).tldr_fr is None


def test_cli_exit_code_and_summary(monkeypatch, tmp_path) -> None:
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    monkeypatch.setattr(settings, "qdrant_path", str(tmp_path / "qdrant"))
    bad = IngestReport(job="daily", attempted=10, indexed=7, failed=[("x", "e")] * 3)
    monkeypatch.setattr(jobs, "run", lambda name, **kw: bad)
    assert cli_main(["daily"]) == 1
    assert "daily" in summary.read_text(encoding="utf-8")
    good = IngestReport(job="daily", attempted=10, indexed=9, failed=[("x", "e")])
    monkeypatch.setattr(jobs, "run", lambda name, **kw: good)
    assert cli_main(["daily"]) == 0


# ---------------------------------------------------------------- LLM wrapper
def test_strip_think_stream() -> None:
    parts = ["<thi", "nk>secret", " stuff</think>", "Bon", "jour"]
    assert "".join(llm_mod.strip_think(iter(parts))) == "Bonjour"


def test_strip_think_passthrough() -> None:
    assert "".join(llm_mod.strip_think(iter(["a < b", " ok"]))) == "a < b ok"


def test_abstract_only_paper_is_searchable(store: Store) -> None:
    meta = _papers(1)[0].model_copy(
        update={"abstract": "We introduce the zorblax objective for contrastive learning."}
    )
    _ingest(store, [meta], set())
    hits = store.hybrid_search(
        [FakeDense().embed_query("zorblax")], [FakeSparse().embed_query("zorblax")], limit=5
    )
    assert [h.chunk.arxiv_id for h in hits] == [meta.arxiv_id]
    assert hits[0].chunk.section == "Abstract"
    assert store.paper_status(meta.arxiv_id) == "abstract"


def test_fulltext_replaces_abstract_chunk(store: Store) -> None:
    meta = _papers(1)[0]
    _ingest(store, [meta], set())
    _ingest(store, [meta], {meta.arxiv_id})
    hits = store.hybrid_search(
        [FakeDense().embed_query("body")], [FakeSparse().embed_query("body")], limit=50
    )
    assert hits and all(h.chunk.section != "Abstract" for h in hits)


# ---------------------------------------------------------------- index hébergé
@pytest.fixture()
def hosted_calls(monkeypatch):
    from contextlib import contextmanager

    import ai_rag.ingest.__main__ as cli
    from ai_rag.config import settings
    from ai_rag.index import hub

    calls: list[tuple] = []

    @contextmanager
    def fake_hosted(write):
        calls.append(("hosted", write))
        yield

    monkeypatch.setattr(cli, "hosted_index", fake_hosted)
    monkeypatch.setattr(hub, "restart_space", lambda space, **k: calls.append(("restart", space)))
    monkeypatch.setattr(settings, "hf_dataset", "me/index")
    monkeypatch.setattr(settings, "hf_space", "me/space")
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    return calls


def test_cli_runs_inside_hosted_index_then_restarts_space(hosted_calls, monkeypatch) -> None:
    monkeypatch.setattr(jobs, "run", lambda name, **kw: IngestReport(job=name))
    assert cli_main(["daily"]) == 0
    assert hosted_calls == [("hosted", True), ("restart", "me/space")]


def test_cli_does_not_restart_space_when_job_crashes(hosted_calls, monkeypatch) -> None:
    def boom(name, **kw):
        raise RuntimeError("qdrant down")

    monkeypatch.setattr(jobs, "run", boom)
    with pytest.raises(RuntimeError):
        cli_main(["daily"])
    assert ("restart", "me/space") not in hosted_calls


def test_cli_refuses_to_ingest_into_a_throwaway_memory_index(monkeypatch, capsys) -> None:
    # Sans HF_DATASET, QDRANT_URL ni QDRANT_PATH, tout le travail serait perdu à la fin du job.
    def must_not_run(name, **kw):
        raise AssertionError("job lancé sur un index en mémoire")

    monkeypatch.setattr(jobs, "run", must_not_run)
    assert cli_main(["foundations"]) == 2
    assert "HF_DATASET" in capsys.readouterr().err


def test_cli_survives_a_failed_space_restart(hosted_calls, monkeypatch) -> None:
    from ai_rag.index import hub

    def refuse(space, **k):
        raise RuntimeError("403")

    monkeypatch.setattr(hub, "restart_space", refuse)
    monkeypatch.setattr(jobs, "run", lambda name, **kw: IngestReport(job=name))
    assert cli_main(["daily"]) == 0
