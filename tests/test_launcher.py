"""Lanceur de l'API (Space) : l'index hébergé est prêt avant que l'API ne démarre."""

from __future__ import annotations

from contextlib import contextmanager

import ai_rag.api.__main__ as launcher


def test_api_starts_inside_read_only_hosted_index(monkeypatch) -> None:
    order: list[str] = []

    @contextmanager
    def fake_hosted(write):
        order.append(f"hosted write={write}")
        yield
        order.append("stopped")

    monkeypatch.setattr(launcher, "hosted_index", fake_hosted)
    monkeypatch.setattr(launcher, "serve", lambda port: order.append(f"serve {port}"))
    monkeypatch.setenv("PORT", "7861")
    launcher.main()
    assert order == ["hosted write=False", "serve 7861", "stopped"]
