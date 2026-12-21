"""Schéma d'une notion du mode Apprendre (content/notions/<id>.json)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class ConnectionRef(BaseModel):
    id: str
    why: str


class PaperRef(BaseModel):
    arxiv_id: str
    title: str
    year: int
    why: str


class Sheet(BaseModel):
    intuition_md: str = Field(min_length=1)
    formalism_md: str = Field(min_length=1)
    example_md: str = Field(min_length=1)
    pitfalls: list[str] = Field(min_length=1)
    connections: list[ConnectionRef] = Field(default_factory=list)
    papers: list[PaperRef] = Field(min_length=1)


class Flashcard(BaseModel):
    front_md: str = Field(min_length=1)
    back_md: str = Field(min_length=1)


class MCQ(BaseModel):
    question_md: str = Field(min_length=1)
    choices: list[str] = Field(min_length=4, max_length=4)
    answer: int = Field(ge=0, le=3)
    explanation_md: str = Field(min_length=1)


class OpenQuestion(BaseModel):
    question_md: str = Field(min_length=1)
    rubric: list[str] = Field(min_length=2)
    model_answer_md: str = Field(min_length=1)


class NotionContent(BaseModel):
    id: str
    domain: str
    title: str
    status: Literal["reviewed", "draft"]
    level: Literal["intro", "intermediaire", "avance"]
    minutes: int = Field(ge=3, le=60)
    summary: str
    sheet: Sheet
    flashcards: list[Flashcard] = Field(min_length=8, max_length=12)
    quiz: list[MCQ] = Field(min_length=5, max_length=5)
    open_questions: list[OpenQuestion] = Field(min_length=2, max_length=2)

    @model_validator(mode="after")
    def _distinct_choices(self) -> NotionContent:
        for q in self.quiz:
            if len(set(q.choices)) != 4:
                raise ValueError(f"choix en double dans : {q.question_md[:60]}")
        return self
