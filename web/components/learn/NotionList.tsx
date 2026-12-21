"use client";

import { ChevronRight, Clock, Lock } from "lucide-react";
import Link from "next/link";
import { mastery } from "@/lib/progress";
import type { NotionSummary } from "@/lib/types";
import { useProgress } from "@/lib/useProgress";
import { DraftBadge } from "./DraftBadge";
import { MasteryRing } from "./MasteryRing";

const LEVEL: Record<string, string> = { intro: "Introduction", intermediaire: "Intermédiaire", avance: "Avancé" };

export function NotionList({
  domainId,
  notions,
  titles,
}: {
  domainId: string;
  notions: NotionSummary[];
  /** Titres de toutes les notions (prérequis d'autres domaines inclus). */
  titles: Record<string, string>;
}) {
  const { progress, ready } = useProgress();

  return (
    <ol className="relative space-y-3">
      <span className="absolute bottom-6 left-[27px] top-6 w-px bg-line" aria-hidden />
      {notions.map((n, i) => {
        const m = ready && n.available ? mastery(progress, n.id, n.cards) : 0;
        const body = (
          <>
            <span className="relative z-10 grid size-[54px] shrink-0 place-items-center rounded-full border border-line bg-surface">
              {n.available ? (
                <MasteryRing value={m} size={46} />
              ) : (
                <span className="font-serif text-lg font-semibold text-muted">{i + 1}</span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-[17px] font-semibold leading-snug">{n.title}</span>
                {n.status === "draft" && <DraftBadge />}
              </span>
              <span className="mt-1 block text-sm leading-relaxed text-muted">{n.summary}</span>
              <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                {n.available ? (
                  <>
                    {n.level && <span>{LEVEL[n.level]}</span>}
                    {n.minutes && (
                      <span className="flex items-center gap-1">
                        <Clock className="size-3" /> {n.minutes} min
                      </span>
                    )}
                  </>
                ) : (
                  <span className="flex items-center gap-1">
                    <Lock className="size-3" /> Fiche bientôt disponible
                  </span>
                )}
                {n.prerequisites.length > 0 && (
                  <span>Prérequis : {n.prerequisites.map((p) => titles[p] ?? p).join(", ")}</span>
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 self-center text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
          </>
        );
        return (
          <li key={n.id}>
            <Link
              href={`/apprendre/${domainId}/${n.id}`}
              className={`group flex gap-4 rounded-2xl border p-3 pr-4 transition ${
                n.available
                  ? "border-line bg-surface hover:border-accent/50 hover:shadow-card"
                  : "border-dashed border-line bg-transparent opacity-75 hover:opacity-100"
              }`}
            >
              {body}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
