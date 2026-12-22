"""Services factices (AI_RAG_FAKE=1) : démo et développement du frontend sans clés ni modèles."""

from __future__ import annotations

import time
from collections.abc import Iterator
from datetime import date, timedelta
from typing import Any

from ai_rag.api.deps import Services
from ai_rag.models import Chunk, PaperMeta, ScoredChunk
from ai_rag.rag.answer import source_dict

_TODAY = date.today()
_PAPERS = [
    PaperMeta(
        arxiv_id="2002.05709",
        title="A Simple Framework for Contrastive Learning of Visual Representations",
        authors=["Ting Chen", "Simon Kornblith", "Mohammad Norouzi", "Geoffrey Hinton"],
        abstract="SimCLR: contrastive learning of visual representations with strong augmentations, a projection head and large batches.",
        published=date(2020, 2, 13),
        citations=21000,
        source="foundation",
    ),
    PaperMeta(
        arxiv_id="1807.03748",
        title="Representation Learning with Contrastive Predictive Coding",
        authors=["Aaron van den Oord", "Yazhe Li", "Oriol Vinyals"],
        abstract="CPC introduces the InfoNCE loss, a lower bound on mutual information.",
        published=date(2018, 7, 10),
        citations=11000,
        source="foundation",
    ),
    PaperMeta(
        arxiv_id="2612.23279",
        title="AASIST4: A Large-Scale Study of Speech Deepfake Detection",
        authors=["A. Author"],
        abstract="A large-scale study of speech deepfake detection across foundation models.",
        published=_TODAY - timedelta(days=2),
        upvotes=134,
        source="daily",
        tldr_fr="Une étude à grande échelle montre que les modèles de fondation audio détectent mieux les deepfakes vocaux.",
    ),
    PaperMeta(
        arxiv_id="2612.28817",
        title="Scaling Test-Time Compute for Agents",
        authors=["B. Author"],
        abstract="We study how agents benefit from more inference compute.",
        published=_TODAY - timedelta(days=3),
        upvotes=89,
        source="daily",
        tldr_fr="Allouer plus de calcul à l'inférence améliore nettement les agents sur des tâches longues.",
    ),
]

_ANSWER = (
    "**InfoNCE** est une perte contrastive qui apprend à reconnaître l'échantillon positif parmi "
    "$N-1$ négatifs [2]. Pour une ancre $x$ et son positif $x^+$ :\n\n"
    "$$\\mathcal{L} = -\\log \\frac{\\exp(\\mathrm{sim}(z, z^+)/\\tau)}{\\sum_{j=1}^{N} "
    "\\exp(\\mathrm{sim}(z, z_j)/\\tau)}$$\n\n"
    "- Elle maximise une borne inférieure de l'information mutuelle [2].\n"
    "- SimCLR l'utilise (sous le nom NT-Xent) avec de fortes augmentations et de grands batchs [1].\n\n"
    "| Méthode | Négatifs | Année |\n|---|---|---|\n| CPC | autres pas de temps | 2018 [2] |\n"
    "| SimCLR | autres images du batch | 2020 [1] |\n\n"
    "*(Réponse de démonstration : le serveur tourne en mode factice.)*"
)


def _scored(p: PaperMeta, text: str, section: str) -> ScoredChunk:
    return ScoredChunk(
        chunk=Chunk(
            id="00000000-0000-0000-0000-000000000000",
            arxiv_id=p.arxiv_id,
            section_idx=0,
            chunk_idx=0,
            section=section,
            text=text,
            embed_text=text,
        ),
        paper=p,
        score=0.9,
    )


class FakePipeline:
    def retrieve(self, question: str, **kw: Any) -> list[ScoredChunk]:
        return [
            _scored(
                _PAPERS[0],
                "We show that composition of data augmentations plays a critical role, "
                "and that a learnable nonlinear transformation between the representation and the "
                "contrastive loss substantially improves the quality of the learned representations.",
                "Introduction",
            ),
            _scored(
                _PAPERS[1],
                "We use a probabilistic contrastive loss which induces the latent space to "
                "capture information that is maximally useful to predict future samples (InfoNCE).",
                "Contrastive Predictive Coding",
            ),
        ]

    def stream(self, question: str, **kw: Any) -> Iterator[dict]:
        yield {
            "type": "sources",
            "items": [source_dict(i, s) for i, s in enumerate(self.retrieve(question), 1)],
        }
        for word in _ANSWER.split(" "):
            time.sleep(0.015)
            yield {"type": "token", "text": word + " "}
        yield {"type": "done"}


class FakeLLM:
    def complete_json(
        self, messages: list[dict], model: str | None = None, max_tokens: int = 4000
    ) -> dict:
        answer = messages[-1]["content"]
        score = min(4, len(answer.split()) // 15)
        return {
            "score": score,
            "missing": [] if score >= 3 else ["(démo) un point de la grille"],
            "verdict_md": "Correction de démonstration : en mode factice, la note dépend seulement de la longueur de la réponse.",
        }

    def complete(self, messages: list[dict], **kw: Any) -> str:
        return "Réponse de démonstration."

    def stream(self, messages: list[dict], **kw: Any) -> Iterator[str]:
        text = (
            "Bonne question ! Avant que je te réponde, essaie : que se passerait-il si l'on "
            "retirait les exemples négatifs de la perte ? *(Tuteur de démonstration.)*"
        )
        for word in text.split(" "):
            time.sleep(0.02)
            yield word + " "


class FakeStore:
    def recent_papers(self, days: int, limit: int) -> list[PaperMeta]:
        return [p for p in _PAPERS if p.source == "daily"][:limit]

    def get_meta(self, key: str) -> dict | None:
        if key != "digest:latest":
            return None
        return {
            "week": f"{_TODAY.isocalendar().year}-W{_TODAY.isocalendar().week:02d}",
            "generated": _TODAY.isoformat(),
            "summary_md": "# Les agents passent à l'échelle de l'inférence\n\nCette semaine, deux tendances "
            "dominent : la détection de deepfakes audio [1] et le calcul à l'inférence pour les agents [2].\n\n"
            "À lire en priorité : [2]",
            "papers": [p.model_dump(mode="json") for p in self.recent_papers(7, 10)],
        }

    def counts(self) -> dict[str, int]:
        return {"papers": len(_PAPERS), "chunks": 2}


def fake_services() -> Services:
    return Services(pipeline=FakePipeline(), llm=FakeLLM(), store=FakeStore(), mode="fake")
