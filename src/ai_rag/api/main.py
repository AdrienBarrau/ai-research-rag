"""API FastAPI : recherche en streaming (SSE), actualités, apprentissage."""

from __future__ import annotations

import json
import logging
from collections.abc import Callable, Iterator
from contextlib import asynccontextmanager
from datetime import date
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ai_rag.api.deps import Services, default_services
from ai_rag.config import settings
from ai_rag.learn import grade as grade_mod
from ai_rag.learn import tutor
from ai_rag.llm import LLMError

log = logging.getLogger(__name__)


class Msg(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=8000)


class SearchRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    mode: Literal["fast", "deep"] = "deep"
    history: list[Msg] = Field(default_factory=list, max_length=20)
    since: date | None = None
    domains: list[str] | None = None


class GradeRequest(BaseModel):
    notion_id: str
    question_idx: int = Field(ge=0)
    answer: str = Field(min_length=1, max_length=6000)


class TutorRequest(BaseModel):
    notion_id: str
    messages: list[Msg] = Field(min_length=1, max_length=30)
    socratic: bool = False


def _sse(events: Iterator[dict]) -> StreamingResponse:
    def gen() -> Iterator[str]:
        try:
            for ev in events:
                yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"
        except Exception as e:  # noqa: BLE001 — on termine toujours le flux proprement
            log.exception("Flux interrompu")
            # Un LLMError est déjà rédigé pour l'utilisateur ; le reste ne doit pas fuiter.
            msg = str(e) if isinstance(e, LLMError) else "Le flux a été interrompu. Réessaie."
            yield f"data: {json.dumps({'type': 'error', 'message': msg}, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def create_app(services_factory: Callable[[], Services] = default_services) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.services = services_factory()
        yield

    app = FastAPI(title="AI Research RAG", version="1.0.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )

    def svc(request: Request) -> Services:
        return request.app.state.services

    @app.get("/health")
    def health(request: Request) -> dict:
        s = svc(request)
        try:
            counts = s.store.counts()
        except Exception:  # noqa: BLE001
            counts = {"papers": 0, "chunks": 0}
        return {"status": "ok", "mode": s.mode, **counts}

    @app.post("/search/stream")
    def search_stream(req: SearchRequest, request: Request) -> StreamingResponse:
        s = svc(request)
        return _sse(
            s.pipeline.stream(
                req.question,
                mode=req.mode,
                history=[m.model_dump() for m in req.history],
                since=req.since,
                domains=req.domains,
            )
        )

    @app.get("/papers/recent")
    def papers_recent(request: Request, days: int = 7, limit: int = 30) -> list[dict]:
        papers = svc(request).store.recent_papers(days=min(days, 90), limit=min(limit, 100))
        return [p.model_dump(mode="json") | {"url": p.abs_url} for p in papers]

    @app.get("/digest")
    def digest(request: Request) -> dict:
        d = svc(request).store.get_meta("digest:latest")
        if not d:
            raise HTTPException(404, "Pas encore de lettre hebdomadaire.")
        return d

    @app.post("/learn/grade")
    def learn_grade(req: GradeRequest, request: Request) -> dict:
        try:
            g = grade_mod.grade(req.notion_id, req.question_idx, req.answer, svc(request).llm)
        except KeyError as e:
            raise HTTPException(404, str(e).strip("'")) from e
        except LLMError as e:
            # Pas de 502/503/504 : le front les prend pour un réveil du Space et réessaie.
            raise HTTPException(429 if e.rate_limited else 500, str(e)) from e
        return g.model_dump()

    @app.post("/learn/tutor/stream")
    def learn_tutor(req: TutorRequest, request: Request) -> StreamingResponse:
        s = svc(request)
        return _sse(
            tutor.stream(
                req.notion_id,
                [m.model_dump() for m in req.messages],
                req.socratic,
                s.pipeline,
                s.llm,
            )
        )

    return app


app = create_app()
