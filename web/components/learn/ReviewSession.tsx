"use client";

import { CalendarCheck, Layers, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { loadProgress, saveProgress } from "@/lib/progress";
import { dueCards, formatInterval, previewDue, rateCard, type DueCard, type Rating } from "@/lib/review";
import type { Flashcard } from "@/lib/types";
import { useProgress } from "@/lib/useProgress";
import { ReviewCard } from "./ReviewCard";

export interface DeckNotion {
  title: string;
  domain: string;
  flashcards: Flashcard[];
}

const LABELS: Record<Rating, string> = { 1: "Encore", 2: "Difficile", 3: "Bien", 4: "Facile" };

export function ReviewSession({ deck }: { deck: Record<string, DeckNotion> }) {
  const { progress, ready } = useProgress();
  const [queue, setQueue] = useState<DueCard[] | null>(null);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [stats, setStats] = useState<Record<Rating, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 });
  const [now, setNow] = useState(() => new Date());

  const valid = useCallback((c: DueCard) => Boolean(deck[c.notionId]?.flashcards[c.index]), [deck]);

  // La file est figée au début de la session (ajustement d'état pendant le rendu).
  if (ready && queue === null) setQueue(dueCards(progress, now).filter(valid));

  const current = queue?.[pos];
  const preview = useMemo(
    () => (current && flipped ? previewDue(progress, current.cardId, now) : null),
    [current, flipped, progress, now],
  );

  const rate = useCallback(
    (r: Rating) => {
      if (!current || !flipped) return;
      const t = new Date();
      const p = loadProgress();
      rateCard(p, current.cardId, r, t);
      saveProgress(p);
      setStats((s) => ({ ...s, [r]: s[r] + 1 }));
      // « Encore » : la carte revient en fin de session.
      if (r === 1) setQueue((q) => (q ? [...q, current] : q));
      setPos((i) => i + 1);
      setFlipped(false);
      setNow(t);
    },
    [current, flipped],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!current || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if ((e.key === " " || e.key === "Enter") && !flipped) {
        e.preventDefault();
        setFlipped(true);
        setNow(new Date());
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        rate(Number(e.key) as Rating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, flipped, rate]);

  if (!ready || queue === null) {
    return <div className="h-[360px] animate-pulse rounded-3xl border border-line bg-surface/60" />;
  }

  const total = Object.keys(progress.cards).length;
  const reviewed = Object.values(stats).reduce((a, b) => a + b, 0);

  if (!current) {
    const upcoming = Object.values(progress.cards)
      .map((c) => Date.parse(c.due))
      .filter((t) => t > now.getTime())
      .sort((a, b) => a - b)[0];

    if (total === 0) {
      return (
        <div className="rounded-3xl border border-dashed border-line p-10 text-center">
          <Layers className="mx-auto size-8 text-accent" />
          <p className="mt-4 font-serif text-xl font-semibold">Ton paquet est vide</p>
          <p className="mx-auto mt-2 max-w-md text-muted">
            Ouvre une notion, fais le quiz, puis ajoute ses flashcards à tes révisions. Elles reviendront ici au bon
            moment, juste avant que tu les oublies.
          </p>
          <Link
            href="/apprendre"
            className="mt-6 inline-flex rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink"
          >
            Choisir une notion
          </Link>
        </div>
      );
    }

    return (
      <div className="animate-rise rounded-3xl border border-line bg-surface p-10 text-center">
        {reviewed > 0 ? (
          <PartyPopper className="mx-auto size-8 text-accent" />
        ) : (
          <CalendarCheck className="mx-auto size-8 text-good" />
        )}
        <p className="mt-4 font-serif text-2xl font-semibold">
          {reviewed > 0 ? "Session terminée !" : "Tout est à jour"}
        </p>
        {reviewed > 0 && (
          <div className="mx-auto mt-6 grid max-w-md grid-cols-4 gap-2 text-sm">
            {([1, 2, 3, 4] as Rating[]).map((r) => (
              <div key={r} className="rounded-xl bg-sunken px-2 py-3">
                <p className="font-serif text-2xl font-semibold tabular-nums">{stats[r]}</p>
                <p className="text-xs text-muted">{LABELS[r]}</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-6 text-muted">
          {upcoming
            ? `Prochaine révision dans ${formatInterval(now, new Date(upcoming))}.`
            : "Aucune carte programmée."}{" "}
          {total} carte{total > 1 ? "s" : ""} dans ton paquet.
        </p>
        <Link href="/apprendre" className="mt-6 inline-flex text-sm font-semibold text-accent hover:underline">
          Apprendre une nouvelle notion →
        </Link>
      </div>
    );
  }

  const notion = deck[current.notionId];
  const remaining = queue.length - pos;

  return (
    <div>
      <div className="mb-5 flex items-center gap-3 text-sm text-muted">
        <span className="tabular-nums">
          {remaining} carte{remaining > 1 ? "s" : ""} restante{remaining > 1 ? "s" : ""}
        </span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${(pos / queue.length) * 100}%` }}
          />
        </div>
      </div>
      <ReviewCard
        key={`${current.cardId}-${pos}`}
        card={notion.flashcards[current.index]}
        notionTitle={notion.title}
        notionHref={`/apprendre/${notion.domain}/${current.notionId}`}
        flipped={flipped}
        onFlip={() => {
          setFlipped(true);
          setNow(new Date());
        }}
        onRate={rate}
        preview={preview}
        now={now}
      />
      <p className="mt-5 text-center text-xs text-muted">
        Raccourcis : <kbd>Espace</kbd> pour retourner, <kbd>1</kbd>–<kbd>4</kbd> pour noter.
      </p>
    </div>
  );
}
