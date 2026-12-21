"use client";

import Link from "next/link";
import { Markdown } from "@/components/Markdown";
import { formatInterval, type Rating } from "@/lib/review";
import type { Flashcard } from "@/lib/types";

const RATINGS: { r: Rating; label: string; cls: string }[] = [
  { r: 1, label: "Encore", cls: "border-bad/40 text-bad hover:bg-bad/10" },
  { r: 2, label: "Difficile", cls: "border-warn/40 text-warn hover:bg-warn/10" },
  { r: 3, label: "Bien", cls: "border-good/40 text-good hover:bg-good/10" },
  { r: 4, label: "Facile", cls: "border-accent/40 text-accent hover:bg-accent-soft" },
];

interface ReviewCardProps {
  card: Flashcard;
  notionTitle: string;
  notionHref: string;
  flipped: boolean;
  onFlip: () => void;
  onRate: (r: Rating) => void;
  preview: Record<Rating, Date> | null;
  now: Date;
}

export function ReviewCard({ card, notionTitle, notionHref, flipped, onFlip, onRate, preview, now }: ReviewCardProps) {
  return (
    <div className="animate-rise">
      <div className="min-h-[300px] rounded-3xl border border-line bg-surface p-7 shadow-card sm:p-9">
        <Link href={notionHref} className="text-xs font-semibold uppercase tracking-[0.12em] text-muted hover:text-accent">
          {notionTitle}
        </Link>
        <div className="mt-5 font-serif text-xl leading-snug sm:text-2xl">
          <Markdown>{card.front_md}</Markdown>
        </div>
        {flipped && (
          <div className="animate-rise mt-7 border-t border-dashed border-line pt-6 text-[16px]">
            <Markdown>{card.back_md}</Markdown>
          </div>
        )}
      </div>

      <div className="mt-6">
        {!flipped ? (
          <button
            type="button"
            onClick={onFlip}
            autoFocus
            className="w-full rounded-2xl bg-ink py-3.5 text-sm font-semibold text-paper transition hover:opacity-85"
          >
            Afficher la réponse <kbd className="ml-2 rounded border border-paper/30 px-1.5 text-[11px] font-normal opacity-70">Espace</kbd>
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {RATINGS.map(({ r, label, cls }) => (
              <button
                key={r}
                type="button"
                onClick={() => onRate(r)}
                className={`flex flex-col items-center rounded-2xl border bg-surface py-3 transition ${cls}`}
              >
                <span className="text-sm font-semibold">{label}</span>
                <span className="mt-0.5 text-[11px] text-muted">
                  {preview ? formatInterval(now, preview[r]) : ""} · <kbd>{r}</kbd>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
