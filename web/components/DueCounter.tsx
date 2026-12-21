"use client";

import { Layers } from "lucide-react";
import Link from "next/link";
import { countDue } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";

export function DueCounter() {
  const { progress, ready } = useProgress();
  const due = ready ? countDue(progress) : 0;
  const total = Object.keys(progress.cards).length;

  return (
    <Link
      href="/reviser"
      className="group flex items-center gap-4 rounded-2xl border border-line bg-surface px-5 py-4 transition hover:border-accent/50"
    >
      <span className="grid size-10 place-items-center rounded-xl bg-sunken text-accent">
        <Layers className="size-5" />
      </span>
      <span className="flex-1">
        <span className="block font-serif text-lg font-semibold tabular-nums">
          {!ready ? "…" : due ? `${due} carte${due > 1 ? "s" : ""} à réviser aujourd'hui` : "Rien à réviser aujourd'hui"}
        </span>
        <span className="block text-sm text-muted">
          {ready && total
            ? `${total} carte${total > 1 ? "s" : ""} dans ton paquet · répétition espacée`
            : "Ajoute les flashcards d'une notion pour commencer la répétition espacée"}
        </span>
      </span>
      <span className="text-sm font-semibold text-accent opacity-0 transition group-hover:opacity-100">Réviser →</span>
    </Link>
  );
}
