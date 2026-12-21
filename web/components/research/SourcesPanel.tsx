"use client";

import { BookOpen } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Source } from "@/lib/types";
import { SourceCard } from "./SourceCard";

interface SourcesPanelProps {
  sources: Source[];
  active: number | null;
  /** Incrémenté à chaque clic sur une citation : fait défiler jusqu'à la carte. */
  focusTick: number;
  onHover: (n: number | null) => void;
  loading?: boolean;
}

export function SourcesPanel({ sources, active, focusTick, onHover, loading }: SourcesPanelProps) {
  const refs = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    if (active == null || focusTick === 0) return;
    refs.current.get(active)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- défiler seulement sur clic
  }, [focusTick]);

  return (
    <aside className="flex h-full flex-col" aria-label="Sources">
      <div className="flex items-center gap-2 pb-3 text-sm font-semibold">
        <BookOpen className="size-4 text-accent" />
        Sources
        {sources.length > 0 && <span className="font-normal text-muted">· {sources.length}</span>}
      </div>
      <div className="-mr-2 flex-1 space-y-3 overflow-y-auto pr-2 pb-6">
        {loading && !sources.length &&
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-line bg-surface/60" />
          ))}
        {!loading && !sources.length && (
          <p className="rounded-2xl border border-dashed border-line p-5 text-sm leading-relaxed text-muted">
            Les extraits d&apos;articles utilisés pour répondre s&apos;afficheront ici. Clique sur une citation{" "}
            <span className="rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">1</span> pour
            retrouver le passage.
          </p>
        )}
        {sources.map((s) => (
          <SourceCard
            key={`${s.n}-${s.arxiv_id}`}
            ref={(el) => {
              if (el) refs.current.set(s.n, el);
              else refs.current.delete(s.n);
            }}
            source={s}
            active={active === s.n}
            onHover={onHover}
          />
        ))}
      </div>
    </aside>
  );
}
