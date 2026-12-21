"use client";

import { RotateCw } from "lucide-react";
import { useState } from "react";
import { Markdown } from "@/components/Markdown";
import type { Flashcard } from "@/lib/types";
import { AddCardsButton } from "./AddCardsButton";

export function FlipCard({ card, flipped, onFlip }: { card: Flashcard; flipped: boolean; onFlip: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onFlip}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onFlip();
        }
      }}
      aria-pressed={flipped}
      className={`group relative flex min-h-44 w-full cursor-pointer flex-col rounded-2xl border p-5 text-left transition duration-300 ${
        flipped ? "border-accent/50 bg-accent-soft/40" : "border-line bg-surface hover:border-accent/40"
      }`}
    >
      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {flipped ? "Réponse" : "Question"}
      </span>
      <div className="mt-2 flex-1 text-[15px]">
        <Markdown>{flipped ? card.back_md : card.front_md}</Markdown>
      </div>
      <span className="mt-3 flex items-center gap-1.5 text-xs text-muted opacity-0 transition group-hover:opacity-100">
        <RotateCw className="size-3" /> {flipped ? "Revoir la question" : "Retourner"}
      </span>
    </div>
  );
}

export function Flashcards({ notionId, cards }: { notionId: string; cards: Flashcard[] }) {
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const toggle = (i: number) =>
    setFlipped((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Essaie de répondre de tête, puis retourne la carte. Ajoute-les à tes révisions pour les revoir au bon moment.
        </p>
        <AddCardsButton notionId={notionId} count={cards.length} />
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {cards.map((c, i) => (
          <FlipCard key={i} card={c} flipped={flipped.has(i)} onFlip={() => toggle(i)} />
        ))}
      </div>
    </div>
  );
}
