import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewSession, type DeckNotion } from "@/components/learn/ReviewSession";
import { getAllNotions } from "@/lib/content";

export const metadata: Metadata = {
  title: "Réviser",
  description: "Répétition espacée (FSRS) des flashcards de tes notions.",
};

export default function ReviewPage() {
  const deck: Record<string, DeckNotion> = Object.fromEntries(
    getAllNotions().map((n) => [n.id, { title: n.title, domain: n.domain, flashcards: n.flashcards }]),
  );
  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-accent">Répétition espacée</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight">Réviser</h1>
        <p className="mt-3 leading-relaxed text-muted">
          Chaque carte revient juste avant que tu l&apos;oublies (algorithme FSRS). Réponds de tête, retourne, puis
          dis honnêtement si c&apos;était facile.
        </p>
      </header>
      <Suspense fallback={<div className="h-[360px] animate-pulse rounded-3xl border border-line bg-surface/60" />}>
        <ReviewSession deck={deck} />
      </Suspense>
    </div>
  );
}
