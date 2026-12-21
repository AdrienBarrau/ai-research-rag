"use client";

import { ChevronDown, Loader2, Send } from "lucide-react";
import { useState } from "react";
import { Markdown } from "@/components/Markdown";
import { postJSON } from "@/lib/api";
import { recordOpen, updateProgress } from "@/lib/progress";
import type { Grade, OpenQuestion as OpenQuestionData } from "@/lib/types";

const SCORE_LABEL = ["Hors sujet", "Très incomplet", "Partiel", "Bien", "Excellent"];

export function OpenQuestion({ notionId, index, question }: { notionId: string; index: number; question: OpenQuestionData }) {
  const [answer, setAnswer] = useState("");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [loading, setLoading] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showModel, setShowModel] = useState(false);

  const submit = async () => {
    if (!answer.trim() || loading) return;
    setLoading(true);
    setError(null);
    setGrade(null);
    try {
      const g = await postJSON<Grade>(
        "/learn/grade",
        { notion_id: notionId, question_idx: index, answer },
        { onWaking: () => setWaking(true) },
      );
      setGrade(g);
      updateProgress((p) => recordOpen(p, notionId, index, g.score));
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "Correction impossible."} Tu peux comparer ta réponse avec la réponse modèle ci-dessous.`,
      );
    } finally {
      setLoading(false);
      setWaking(false);
    }
  };

  return (
    <article className="rounded-3xl border border-line bg-surface p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Question ouverte {index + 1}</p>
      <div className="mt-2 font-serif text-lg font-semibold leading-snug">
        <Markdown>{question.question_md}</Markdown>
      </div>

      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={6}
        maxLength={6000}
        placeholder="Réponds avec tes mots : explique, justifie, donne un exemple…"
        aria-label={`Ta réponse à la question ${index + 1}`}
        className="mt-4 w-full resize-y rounded-2xl border border-line bg-paper/60 p-4 text-[15px] leading-relaxed outline-none transition focus:border-accent/60"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={!answer.trim() || loading}
          className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-40"
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {loading ? (waking ? "Le correcteur se réveille…" : "Correction…") : "Faire corriger"}
        </button>
        <span className="text-xs text-muted">Corrigé par IA selon une grille, note sur 4.</span>
      </div>

      {error && <p className="mt-4 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm">{error}</p>}

      {grade && (
        <div className="animate-rise mt-5 rounded-2xl border border-line bg-sunken/60 p-5">
          <div className="flex items-center gap-3">
            <div className="flex gap-1" aria-label={`Note ${grade.score} sur 4`}>
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-2 w-7 rounded-full ${i <= grade.score ? (grade.score >= 3 ? "bg-good" : "bg-accent") : "bg-line"}`} />
              ))}
            </div>
            <span className="text-sm font-semibold">
              {grade.score}/4 · {SCORE_LABEL[grade.score] ?? ""}
            </span>
          </div>
          <Markdown className="mt-3 text-[15px]">{grade.verdict_md}</Markdown>
          {grade.missing.length > 0 && (
            <div className="mt-3">
              <p className="text-sm font-semibold">Ce qui manquait</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                {grade.missing.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setShowModel((s) => !s)}
        aria-expanded={showModel}
        className="mt-5 flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
      >
        <ChevronDown className={`size-4 transition ${showModel ? "rotate-180" : ""}`} />
        {showModel ? "Masquer la réponse modèle" : "Voir la réponse modèle et la grille"}
      </button>
      {showModel && (
        <div className="animate-rise mt-3 space-y-4 border-l-2 border-accent pl-4">
          <Markdown className="text-[15px]">{question.model_answer_md}</Markdown>
          <div>
            <p className="text-sm font-semibold">Grille de correction</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
              {question.rubric.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </article>
  );
}
