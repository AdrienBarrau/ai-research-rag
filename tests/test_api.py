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
