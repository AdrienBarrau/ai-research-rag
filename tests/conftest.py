import sys
from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"
sys.path.insert(0, str(Path(__file__).parent))


@pytest.fixture(autouse=True)
def _no_http_waits(monkeypatch):
    """Pas d'attente réelle (throttle arXiv, backoff) pendant les tests."""
    from ai_rag.sources import http

    monkeypatch.setattr(http, "_BACKOFF", 0, raising=False)
    monkeypatch.setattr(http, "_MIN_INTERVAL", {}, raising=False)
