"""Doublures de test partagées : embedders déterministes, LLM scripté."""

from __future__ import annotations

import hashlib
import math
import re
from collections.abc import Iterator

from qdrant_client.models import SparseVector

DIM = 8


def _tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def _h(tok: str) -> int:
    return int(hashlib.md5(tok.encode()).hexdigest(), 16)


class FakeDense:
    dim = DIM

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [self.embed_query(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        v = [0.0] * DIM
        for tok in _tokens(text):
            v[_h(tok) % DIM] += 1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v] if any(v) else [1.0] + [0.0] * (DIM - 1)


class FakeSparse:
    def embed(self, texts: list[str]) -> list[SparseVector]:
        return [self.embed_query(t) for t in texts]

    def embed_query(self, text: str) -> SparseVector:
        counts: dict[int, float] = {}
        for tok in _tokens(text):
            i = _h(tok) % 100_000
            counts[i] = counts.get(i, 0.0) + 1.0
        if not counts:
            counts = {0: 1.0}
        return SparseVector(indices=list(counts), values=list(counts.values()))


class FakeLLM:
    """Renvoie des réponses scriptées ; `fail` = exception à lever."""

    def __init__(self, json_reply: dict | None = None, text: str = "Réponse [1].", fail=None):
        self.json_reply = json_reply or {}
        self.text = text
        self.fail = fail
        self.calls: list[list[dict]] = []

    def complete(self, messages, model=None, max_tokens=1200) -> str:
        self.calls.append(messages)
        if self.fail:
            raise self.fail
        return self.text

    def complete_json(self, messages, model=None, max_tokens=4000) -> dict:
        self.calls.append(messages)
        if self.fail:
            raise self.fail
        return self.json_reply

    def stream(self, messages, model=None, max_tokens=1500) -> Iterator[str]:
        self.calls.append(messages)
        if self.fail:
            raise self.fail
        for word in self.text.split(" "):
            yield word + " "
