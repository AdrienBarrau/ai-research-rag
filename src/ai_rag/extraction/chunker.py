"""Découpage par section : ~chunk_chars caractères, chevauchement, jamais à cheval sur deux sections."""

from __future__ import annotations

import re
import uuid

from ai_rag.config import settings
from ai_rag.models import Chunk, PaperMeta, Section

_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z$(\[])")


def chunk_id(arxiv_id: str, section_idx: int, chunk_idx: int) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{arxiv_id}|{section_idx}|{chunk_idx}"))


def _units(text: str, size: int) -> list[str]:
    """Paragraphes, redécoupés en phrases (puis en tranches) s'ils dépassent `size`."""
    out: list[str] = []
    for para in (p.strip() for p in text.split("\n\n")):
        if not para:
            continue
        if len(para) <= size:
            out.append(para)
            continue
        for sent in _SENT.split(para):
            while len(sent) > size:
                cut = sent.rfind(" ", 0, size)
                cut = cut if cut > size // 2 else size
                out.append(sent[:cut])
                sent = sent[cut:].lstrip()
            if sent:
                out.append(sent)
    return out


def _overlap(text: str, n: int) -> str:
    if n <= 0 or len(text) <= n:
        return ""
    tail = text[-n:]
    sp = tail.find(" ")
    return tail[sp + 1 :] if sp != -1 else tail


def _split(text: str, size: int, overlap: int) -> list[str]:
    chunks: list[str] = []
    cur = ""
    for unit in _units(text, size):
        sep = "\n\n" if "\n" in text else " "
        if cur and len(cur) + len(sep) + len(unit) > size + overlap:
            chunks.append(cur)
            prefix = _overlap(cur, overlap)
            cur = f"{prefix} {unit}" if prefix else unit
        else:
            cur = f"{cur}{sep}{unit}" if cur else unit
    if cur:
        chunks.append(cur)
    return chunks


def abstract_chunk(meta: PaperMeta) -> Chunk:
    """Chunk unique « Abstract » pour un papier non lu en entier : le rend cherchable."""
    return Chunk(
        id=chunk_id(meta.arxiv_id, -1, 0),
        arxiv_id=meta.arxiv_id,
        section_idx=-1,
        chunk_idx=0,
        section="Abstract",
        text=meta.abstract,
        embed_text=f"{meta.title} — Abstract\n{meta.abstract}",
    )


def chunk_paper(meta: PaperMeta, sections: list[Section]) -> list[Chunk]:
    out: list[Chunk] = []
    for s_idx, sec in enumerate(sections):
        for c_idx, text in enumerate(
            _split(sec.text, settings.chunk_chars, settings.chunk_overlap)
        ):
            out.append(
                Chunk(
                    id=chunk_id(meta.arxiv_id, s_idx, c_idx),
                    arxiv_id=meta.arxiv_id,
                    section_idx=s_idx,
                    chunk_idx=c_idx,
                    section=sec.title,
                    text=text,
                    embed_text=f"{meta.title} — {sec.title}\n{text}",
                )
            )
    return out
