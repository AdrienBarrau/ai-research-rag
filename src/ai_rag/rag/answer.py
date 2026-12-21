"""Construction du prompt de réponse et format des sources envoyées au frontend."""

from __future__ import annotations

from typing import Any

from ai_rag.models import ScoredChunk

NO_SOURCES_MESSAGE = (
    "Je n'ai trouvé aucun passage pertinent dans la base de papiers, ni dans la recherche en "
    "direct, pour répondre à cette question. Essaie de la reformuler avec des termes techniques "
    "(nom de méthode, de modèle, de benchmark) ou d'élargir la période."
)

SYSTEM = """Tu es un chercheur expert en IA. Tu réponds en français à partir des extraits de papiers fournis.

Règles strictes :
- Appuie chaque affirmation factuelle sur une source avec sa citation [n] (plusieurs : [1][3]).
- N'invente rien : si les extraits ne suffisent pas, dis précisément ce qui manque. Tu peux ajouter
  des connaissances générales bien établies, en le signalant clairement (« hors sources »).
- Pour un état de l'art : papier, métrique, valeur, date.
- Les sources marquées « hors base » viennent d'une recherche en direct (résumé seulement).
- Structure : réponse directe en 1–2 phrases, puis détails (listes, tableaux Markdown, formules en
  LaTeX $...$ si utile). Termes techniques anglais conservés quand ils sont d'usage.
- Ne termine pas par une liste de références : l'interface affiche déjà les sources."""


def format_context(sources: list[ScoredChunk]) -> str:
    blocks = []
    for i, s in enumerate(sources, 1):
        tag = " — hors base" if s.live else ""
        blocks.append(
            f"[{i}] {s.paper.title} (arXiv {s.paper.arxiv_id}, {s.paper.published:%Y-%m}){tag}\n"
            f"Section : {s.chunk.section}\n{s.chunk.text}"
        )
    return "\n\n---\n\n".join(blocks)


def build_messages(
    question: str, sources: list[ScoredChunk], history: list[dict] | None = None
) -> list[dict]:
    msgs: list[dict] = [{"role": "system", "content": SYSTEM}]
    for m in (history or [])[-6:]:
        if m.get("role") in {"user", "assistant"} and m.get("content"):
            msgs.append({"role": m["role"], "content": str(m["content"])[:4000]})
    msgs.append(
        {
            "role": "user",
            "content": f"## Extraits de papiers\n\n{format_context(sources)}\n\n## Question\n\n{question}",
        }
    )
    return msgs


def source_dict(n: int, s: ScoredChunk) -> dict[str, Any]:
    p = s.paper
    return {
        "n": n,
        "arxiv_id": p.arxiv_id,
        "title": p.title,
        "authors": p.authors[:3],
        "published": p.published.isoformat(),
        "section": s.chunk.section,
        "text": s.chunk.text[:1500],
        "url": p.abs_url,
        "pdf_url": p.pdf_url,
        "live": s.live,
        "score": round(s.score, 4),
        "upvotes": p.upvotes,
        "citations": p.citations,
    }
