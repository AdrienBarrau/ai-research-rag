from datetime import date

import httpx
import respx
from conftest import FIXTURES

from ai_rag.sources import arxiv_api, hf_daily, openalex


@respx.mock
def test_hf_fetch_day_sorted_by_upvotes() -> None:
    respx.get("https://huggingface.co/api/daily_papers").mock(
        return_value=httpx.Response(200, text=(FIXTURES / "hf_daily.json").read_text("utf-8"))
    )
    papers = hf_daily.fetch_day(date(2026, 12, 18))
    assert len(papers) == 6
    ups = [p.upvotes for p in papers]
    assert ups == sorted(ups, reverse=True)
    assert papers[0].arxiv_id == "2612.23279"
    assert all(p.source == "daily" for p in papers)
    assert papers[0].abstract and papers[0].authors


@respx.mock
def test_hf_search_returns_papers() -> None:
    respx.get("https://huggingface.co/api/papers/search").mock(
        return_value=httpx.Response(200, text=(FIXTURES / "hf_search.json").read_text("utf-8"))
    )
    papers = hf_daily.search("sparse autoencoders", limit=3)
    assert 1 <= len(papers) <= 3
    assert all(p.source == "live" and p.title for p in papers)


@respx.mock
def test_openalex_top_cited_canonical_unique() -> None:
    respx.get("https://api.openalex.org/works").mock(
        return_value=httpx.Response(200, text=(FIXTURES / "openalex.json").read_text("utf-8"))
    )
    res = openalex.top_cited("self-supervised representation learning", n=10)
    ids = [i for i, _ in res]
    assert len(ids) == len(set(ids))
    assert "1810.04805" in ids
    cites = [c for _, c in res]
    assert cites == sorted(cites, reverse=True)
    assert all("v" not in i for i in ids)


@respx.mock
def test_openalex_skips_works_without_arxiv() -> None:
    payload = {
        "results": [
            {"title": "x", "cited_by_count": 9, "ids": {"doi": "d"}, "locations": []},
            {
                "title": "y",
                "cited_by_count": 5,
                "ids": {},
                "locations": [{"landing_page_url": "http://arxiv.org/abs/2002.05709v2"}],
            },
        ]
    }
    respx.get("https://api.openalex.org/works").mock(return_value=httpx.Response(200, json=payload))
    assert openalex.top_cited("q", n=5) == [("2002.05709", 5)]


@respx.mock
def test_arxiv_fetch_by_ids_parses_atom() -> None:
    respx.get("https://export.arxiv.org/api/query").mock(
        return_value=httpx.Response(200, text=(FIXTURES / "arxiv_atom.xml").read_text("utf-8"))
    )
    papers = arxiv_api.fetch_by_ids(["2002.05709", "2312.00752v2"])
    by_id = {p.arxiv_id: p for p in papers}
    simclr = by_id["2002.05709"]
    assert simclr.title.startswith("A Simple Framework for Contrastive Learning")
    assert "Ting Chen" in simclr.authors
    assert simclr.published == date(2020, 2, 13)
    assert "cs.LG" in simclr.categories
    assert "2312.00752" in by_id


@respx.mock
def test_http_retries_on_429(monkeypatch) -> None:
    from ai_rag.sources import http

    monkeypatch.setattr(http, "_BACKOFF", 0)
    route = respx.get("https://api.openalex.org/works").mock(
        side_effect=[httpx.Response(429), httpx.Response(200, json={"results": []})]
    )
    assert openalex.top_cited("q", n=5) == []
    assert route.call_count == 2


class _Clock:
    def __init__(self) -> None:
        self.now, self.sleeps = 1000.0, []

    def monotonic(self) -> float:
        return self.now

    def sleep(self, s: float) -> None:
        self.sleeps.append(s)
        self.now += s


@respx.mock
def test_arxiv_hosts_share_a_3s_throttle(monkeypatch) -> None:
    from ai_rag.sources import http

    clock = _Clock()
    monkeypatch.setattr(http, "time", clock)
    monkeypatch.setattr(http, "_last_call", {})
    monkeypatch.setattr(http, "_MIN_INTERVAL", {"arxiv.org": 3.0})
    respx.get(url__regex=r"https://(export\.)?arxiv\.org/.*").mock(
        return_value=httpx.Response(200, text="ok")
    )
    respx.get("https://huggingface.co/api/x").mock(return_value=httpx.Response(200))
    http.get("https://arxiv.org/html/1")
    clock.now += 1.0
    http.get("https://export.arxiv.org/api/query")
    http.get("https://huggingface.co/api/x")
    assert clock.sleeps == [2.0]


@respx.mock
def test_live_search_fails_fast(monkeypatch) -> None:
    from ai_rag.rag import live
    from ai_rag.sources import http

    seen: list[dict] = []
    real_get = http.get

    def spy(url, params=None, **kw):
        seen.append(kw)
        return real_get(url, params, **kw)

    monkeypatch.setattr(http, "get", spy)
    hf = respx.get("https://huggingface.co/api/papers/search").mock(
        return_value=httpx.Response(503)
    )
    ax = respx.get("https://export.arxiv.org/api/query").mock(return_value=httpx.Response(503))
    assert live.live_search("q") == []
    assert hf.call_count == 1 and ax.call_count == 1
    assert seen and all(kw.get("timeout", 30) <= 10 for kw in seen)
