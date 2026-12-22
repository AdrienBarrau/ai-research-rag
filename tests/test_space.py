"""Déploiement sur un Space Gradio (ZeroGPU gratuit) : dossier généré, app montée, CPU forcé."""

from __future__ import annotations

import io
import tarfile
import tomllib
from pathlib import Path

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from ai_rag import deploy
from ai_rag.config import PROJECT_ROOT, settings
from ai_rag.device import resolve_device


# ------------------------------------------------------------ processeur
def test_device_can_be_forced_to_cpu_even_with_cuda(monkeypatch) -> None:
    import torch

    monkeypatch.setattr(torch.cuda, "is_available", lambda: True)
    monkeypatch.setattr(settings, "torch_device", "cpu")
    assert resolve_device() == "cpu"
    monkeypatch.setattr(settings, "torch_device", "auto")
    assert resolve_device() == "cuda"


# ------------------------------------------------------------ dossier du Space
def test_space_requirements_follow_pyproject() -> None:
    req = deploy.space_requirements(PROJECT_ROOT / "pyproject.toml").splitlines()
    deps = tomllib.loads((PROJECT_ROOT / "pyproject.toml").read_text("utf-8"))["project"][
        "dependencies"
    ]
    assert req[0] == f"torch=={deploy.TORCH_VERSION}"  # version supportée par ZeroGPU
    assert set(deps) <= set(req)
    assert not any(r.startswith(("gradio", "-e", "spaces")) for r in req)  # fournis par le Space


def test_space_readme_header() -> None:
    head = deploy.space_readme()
    assert head.startswith("---\n")
    for line in (
        "sdk: gradio",
        f"sdk_version: {deploy.GRADIO_VERSION}",
        'python_version: "3.12"',
        "app_file: app.py",
    ):
        assert line in head


def test_build_space_dir(tmp_path: Path) -> None:
    out = deploy.build_space(tmp_path / "space")
    for f in ("app.py", "requirements.txt", "README.md", "src/ai_rag/__init__.py"):
        assert (out / f).is_file(), f
    assert (out / "content" / "curriculum.yaml").is_file()
    assert not list(out.rglob("__pycache__"))
    app = (out / "app.py").read_text("utf-8")
    assert app.index("import spaces") < app.index("from ai_rag")  # spaces avant torch


# ------------------------------------------------------------ app du Space
def test_space_app_serves_api_and_status_page(monkeypatch) -> None:
    pytest.importorskip("gradio")
    from ai_rag import space_app
    from ai_rag.api.fake import fake_services

    app = space_app.build_app(fake_services)
    with TestClient(app) as c:
        assert c.get("/health").json()["mode"] == "fake"
        r = c.get("/")
        assert r.status_code == 200 and "text/html" in r.headers["content-type"]


def test_space_app_never_starts_gradio_node_server(monkeypatch) -> None:
    # Sur les Spaces, GRADIO_SSR_MODE=true : monté dans FastAPI, Gradio lancerait un serveur Node
    # qui prend le premier port libre dès 7860, avant uvicorn → « address already in use ».
    pytest.importorskip("gradio")
    import gradio.routes

    from ai_rag import space_app
    from ai_rag.api.fake import fake_services

    def node_server_started(*_a, **_k):
        raise AssertionError("serveur Node SSR démarré")

    monkeypatch.setenv("GRADIO_SSR_MODE", "true")
    monkeypatch.setattr(gradio.routes, "start_node_server", node_server_started)
    space_app.build_app(fake_services)


def test_space_defaults_cpu_and_fewer_rerank_candidates(monkeypatch) -> None:
    from ai_rag import space_app

    monkeypatch.setattr(settings, "torch_device", "auto")
    monkeypatch.setattr(settings, "rerank_candidates", 40)
    monkeypatch.delenv("TORCH_DEVICE", raising=False)
    monkeypatch.delenv("RERANK_CANDIDATES", raising=False)
    space_app.apply_space_defaults()
    assert settings.torch_device == "cpu" and settings.rerank_candidates == 24


# ------------------------------------------------------------ binaire Qdrant
@respx.mock
def test_ensure_qdrant_downloads_once(tmp_path: Path) -> None:
    from ai_rag.index.server import ensure_qdrant

    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        data = b"#!/bin/sh\n"
        info = tarfile.TarInfo("qdrant")
        info.size, info.mode = len(data), 0o755
        tar.addfile(info, io.BytesIO(data))
    route = respx.get(url__regex=r"https://github\.com/qdrant/qdrant/releases/.*").mock(
        return_value=httpx.Response(200, content=buf.getvalue())
    )
    path = ensure_qdrant("v1.21.0", tmp_path)
    assert Path(path).read_bytes() == b"#!/bin/sh\n"
    assert ensure_qdrant("v1.21.0", tmp_path) == path
    assert route.call_count == 1
