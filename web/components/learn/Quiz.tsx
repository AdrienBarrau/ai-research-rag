"use client";

import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { Markdown } from "@/components/Markdown";
import { recordQuiz, updateProgress } from "@/lib/progress";
import type { MCQ } from "@/lib/types";
import { AddCardsButton } from "./AddCardsButton";

const LETTERS = ["A", "B", "C", "D"];

function verdict(score: number, total: number): string {
  if (score === total) return "Sans faute. Notion maîtrisée !";
  if (score >= total - 1) return "Très bien : relis l'explication de la question manquée.";
  if (score >= total / 2) return "Pas mal. Repasse sur la fiche pour consolider.";
  return "À retravailler : relis la fiche puis retente le quiz.";
}

export function Quiz({ notionId, questions, cardCount }: { notionId: string; questions: MCQ[]; cardCount: number }) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const q = questions[idx];
  const total = questions.length;

  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === q.answer) setScore((s) => s + 1);
  };

  const next = () => {
    if (idx + 1 < total) {
      setIdx(idx + 1);
      setPicked(null);
      return;
    }
    setFinished(true);
    updateProgress((p) => recordQuiz(p, notionId, score));
  };

  const restart = () => {
    setIdx(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  };

  if (finished) {
    return (
      <div className="animate-rise rounded-3xl border border-line bg-surface p-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-muted">Résultat</p>
        <p className="mt-3 font-serif text-6xl font-semibold tabular-nums">
          {score}
          <span className="text-3xl text-muted">/{total}</span>
        </p>
        <p className="mt-3 text-muted">{verdict(score, total)}</p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <AddCardsButton notionId={notionId} count={cardCount} />
          <button
            type="button"
            onClick={restart}
            className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium text-muted transition hover:text-ink"
          >
            <RotateCcw className="size-4" /> Recommencer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-3 text-sm text-muted">
        <span className="tabular-nums">
          Question {idx + 1}/{total}
        </span>
        <div className="flex flex-1 gap-1">
          {questions.map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i < idx || (i === idx && picked !== null) ? "bg-accent" : "bg-line"}`} />
          ))}
        </div>
      </div>

      <div key={idx} className="animate-rise mt-6">
        <div className="font-serif text-xl font-semibold leading-snug">
          <Markdown>{q.question_md}</Markdown>
        </div>
        <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Choix">
          {q.choices.map((c, i) => {
            const isAnswer = i === q.answer;
            const isPicked = i === picked;
            const state =
              picked === null ? "idle" : isAnswer ? "right" : isPicked ? "wrong" : "dim";
            return (
              <div
                key={i}
                role="radio"
                aria-checked={isPicked}
                aria-disabled={picked !== null}
                tabIndex={picked === null ? 0 : -1}
                onClick={() => pick(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    pick(i);
                  }
                }}
                className={`flex items-start gap-3 rounded-2xl border px-4 py-3 transition ${
                  state === "idle"
                    ? "cursor-pointer border-line bg-surface hover:border-accent/50"
                    : state === "right"
                      ? "border-good/60 bg-good/10"
                      : state === "wrong"
                        ? "border-bad/60 bg-bad/10"
                        : "border-line opacity-55"
                }`}
              >
                <span
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    state === "right"
                      ? "bg-good text-paper"
                      : state === "wrong"
                        ? "bg-bad text-paper"
                        : "bg-sunken text-muted"
                  }`}
                >
                  {state === "right" ? <Check className="size-3.5" /> : state === "wrong" ? <X className="size-3.5" /> : LETTERS[i]}
                </span>
                <Markdown className="flex-1 text-[15px]">{c}</Markdown>
              </div>
            );
          })}
        </div>

        {picked !== null && (
          <div className="animate-rise mt-5 rounded-2xl border border-line bg-sunken/60 p-5">
            <p className={`text-sm font-semibold ${picked === q.answer ? "text-good" : "text-bad"}`}>
              {picked === q.answer ? "Bonne réponse" : `Raté — la bonne réponse était ${LETTERS[q.answer]}`}
            </p>
            <Markdown className="mt-2 text-[15px]">{q.explanation_md}</Markdown>
            <button
              type="button"
              onClick={next}
              autoFocus
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper transition hover:opacity-85"
            >
              {idx + 1 < total ? "Question suivante" : "Voir le résultat"} <ArrowRight className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
