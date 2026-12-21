"use client";

import { ArrowUpRight, MessageSquareText, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getJSON } from "@/lib/api";
import type { Paper } from "@/lib/types";

/** « Cette semaine » : 3 papiers les plus votés ; masqué si le backend ne répond pas. */
export function WeekStrip() {
  const [papers, setPapers] = useState<Paper[] | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    getJSON<Paper[]>("/papers/recent?days=7&limit=3", { signal: ctrl.signal, retryDelays: [] })
      .then(setPapers)
      .catch(() => setPapers([]));
    return () => ctrl.abort();
  }, []);

  if (!papers?.length) return null;

  return (
    <section className="animate-rise mt-16" aria-labelledby="week-title">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="week-title" className="font-serif text-2xl font-semibold tracking-tight">
          Cette semaine
        </h2>
        <span className="text-sm text-muted">Les papiers les plus votés sur Hugging Face</span>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {papers.map((p) => (
          <article key={p.arxiv_id} className="flex flex-col rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="font-mono">{p.arxiv_id}</span>
              {p.upvotes != null && (
                <span className="flex items-center gap-1">
                  <ThumbsUp className="size-3" /> {p.upvotes}
                </span>
              )}
            </div>
            <h3 className="mt-2 font-serif text-[17px] font-semibold leading-snug">{p.title}</h3>
            <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-muted">{p.tldr_fr ?? p.abstract}</p>
            <div className="mt-auto flex items-center gap-4 pt-4 text-sm font-medium">
              <Link
                href={`/recherche?q=${encodeURIComponent(`Explique l'article « ${p.title} » : idée, méthode, résultats.`)}`}
                className="flex items-center gap-1.5 text-accent hover:underline"
              >
                <MessageSquareText className="size-4" /> Interroger
              </Link>
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-muted hover:text-ink"
              >
                arXiv <ArrowUpRight className="size-3.5" />
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
