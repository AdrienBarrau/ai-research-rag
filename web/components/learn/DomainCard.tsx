"use client";

import Link from "next/link";
import { mastery } from "@/lib/progress";
import type { NotionSummary } from "@/lib/types";
import { useProgress } from "@/lib/useProgress";
import { DomainIcon } from "./DomainIcon";

interface DomainCardProps {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  notions: Pick<NotionSummary, "id" | "available" | "cards">[];
  index: number;
}

export function DomainCard({ id, title, tagline, icon, notions, index }: DomainCardProps) {
  const { progress, ready } = useProgress();
  const available = notions.filter((n) => n.available);
  const avg = ready && available.length
    ? available.reduce((s, n) => s + mastery(progress, n.id, n.cards), 0) / available.length
    : 0;

  return (
    <Link
      href={`/apprendre/${id}`}
      style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}
      className="animate-rise group flex flex-col rounded-2xl border border-line bg-surface p-5 transition duration-300 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-sunken text-accent transition group-hover:bg-accent group-hover:text-accent-ink">
          <DomainIcon name={icon} className="size-5" />
        </span>
        {available.length > 0 ? (
          <span className="rounded-full bg-good/12 px-2 py-0.5 text-[11px] font-medium text-good">
            {available.length}/{notions.length} prêtes
          </span>
        ) : (
          <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] text-muted">bientôt</span>
        )}
      </div>
      <h2 className="mt-4 font-serif text-lg font-semibold leading-snug">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{tagline}</p>
      <div className="mt-auto pt-5">
        <div className="flex items-center justify-between text-[11px] text-muted">
          <span>{notions.length} notions</span>
          {avg > 0 && <span className="tabular-nums">{Math.round(avg * 100)} % maîtrisé</span>}
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
          <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${avg * 100}%` }} />
        </div>
      </div>
    </Link>
  );
}
