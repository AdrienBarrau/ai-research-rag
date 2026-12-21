"use client";

import { Check, Layers } from "lucide-react";
import Link from "next/link";
import { updateProgress } from "@/lib/progress";
import { addNotionCards, hasNotionCards } from "@/lib/review";
import { useProgress } from "@/lib/useProgress";

/** « Ajouter les cartes à mes révisions » (idempotent). */
export function AddCardsButton({ notionId, count }: { notionId: string; count: number }) {
  const { progress, ready } = useProgress();
  const inDeck = ready && hasNotionCards(progress, notionId);

  if (inDeck) {
    return (
      <Link
        href="/reviser"
        className="inline-flex items-center gap-2 rounded-full border border-good/40 bg-good/10 px-4 py-2 text-sm font-medium text-good"
      >
        <Check className="size-4" /> Cartes dans tes révisions · Réviser
      </Link>
    );
  }
  return (
    <button
      type="button"
      disabled={!ready}
      onClick={() => updateProgress((p) => void addNotionCards(p, notionId, count))}
      className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
    >
      <Layers className="size-4" /> Ajouter les {count} cartes à mes révisions
    </button>
  );
}
