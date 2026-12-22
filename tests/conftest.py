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


@pytest.fixture(autouse=True)
def _isolated_from_dotenv(monkeypatch):
    """Les tests n'utilisent jamais le .env réel (dataset, Space, clés) ni le réseau qui va avec."""
    from ai_rag.config import settings

    for name in ("hf_dataset", "hf_token", "hf_space", "groq_api_key", "qdrant_url", "qdrant_path"):
        monkeypatch.setattr(settings, name, "")
