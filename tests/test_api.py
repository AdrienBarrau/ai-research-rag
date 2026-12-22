import json

import pytest
from fastapi.testclient import TestClient

from ai_rag.api.fake import fake_services
from ai_rag.api.main import create_app
from ai_rag.config import settings


@pytest.fixture()
def client():
    with TestClient(create_app(services_factory=fake_services)) as c:
        yield c


def _events(resp) -> list[dict]:
    return [json.loads(line[6:]) for line in resp.text.splitlines() if line.startswith("data: ")]


def test_health(client: TestClient) -> None:
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok" and r.json()["mode"] == "fake"


def test_search_stream_order(client: TestClient) -> None:
    r = client.post("/search/stream", json={"question": "Qu'est-ce que InfoNCE ?", "mode": "deep"})
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/event-stream")
    types = [e["type"] for e in _events(r)]
    assert types[0] == "sources" and "token" in types and types[-1] == "done"


def test_search_rejects_short_question(client: TestClient) -> None:
    assert client.post("/search/stream", json={"question": "ab"}).status_code == 422


def test_recent_and_digest(client: TestClient) -> None:
    papers = client.get("/papers/recent?days=7&limit=3").json()
    assert 1 <= len(papers) <= 3 and {"arxiv_id", "title", "url"} <= set(papers[0])
    assert "summary_md" in client.get("/digest").json()


def test_grade_unknown_notion_404(client: TestClient) -> None:
    r = client.post("/learn/grade", json={"notion_id": "nope", "question_idx": 0, "answer": "x"})
    assert r.status_code == 404


def test_tutor_stream(client: TestClient) -> None:
    r = client.post(
        "/learn/tutor/stream",
        json={
            "notion_id": "nope",
            "messages": [{"role": "user", "content": "?"}],
            "socratic": False,
        },
    )
    assert _events(r)[0]["type"] == "error"


def test_cors_header(client: TestClient) -> None:
    origin = settings.cors_origins[0]
    r = client.options(
        "/search/stream",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
    )
    assert r.headers.get("access-control-allow-origin") == origin


class _RaisingLLM:
    def __init__(self, err) -> None:
        self.err = err

    def complete_json(self, messages, **kw):
        raise self.err


@pytest.mark.parametrize(
    ("err", "status"),
    [
        (lambda: _llm_error(Exception("429 Too Many Requests")), 429),
        (lambda: _llm_error(Exception("boom secret-internals")), 500),
    ],
)
def test_grade_llm_errors_are_not_waking_codes(err, status) -> None:
    services = fake_services()
    services.llm = _RaisingLLM(err())
    with TestClient(create_app(services_factory=lambda: services)) as c:
        r = c.post(
            "/learn/grade", json={"notion_id": "agent-loop", "question_idx": 0, "answer": "x"}
        )
    assert r.status_code == status
    assert "secret-internals" not in r.json()["detail"]


def _llm_error(e: Exception):
    from ai_rag.llm import _translate

    return _translate(e)


def test_sse_hides_internal_error_details() -> None:
    from ai_rag.api.main import _sse

    def events():
        yield {"type": "token", "text": "a"}
        raise RuntimeError("secret-internals")

    async def collect(resp):
        return [chunk async for chunk in resp.body_iterator]

    import asyncio

    chunks = asyncio.run(collect(_sse(events())))
    body = "".join(c if isinstance(c, str) else c.decode() for c in chunks)
    assert '"type": "error"' in body and "secret-internals" not in body
