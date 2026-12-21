"use client";

import { ArrowUpRight, FileText, Quote, ThumbsUp, Wifi } from "lucide-react";
import { forwardRef, useState } from "react";
import type { Source } from "@/lib/types";

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { year: "numeric", month: "short", timeZone: "UTC" });
}

interface SourceCardProps {
  source: Source;
  active?: boolean;
  compact?: boolean;
  onHover?: (n: number | null) => void;
}

export const SourceCard = forwardRef<HTMLElement, SourceCardProps>(function SourceCard(
  { source: s, active, compact, onHover },
  ref,
) {
  const [open, setOpen] = useState(false);
  return (
    <article
      ref={ref}
      data-source={s.n}
      onMouseEnter={() => onHover?.(s.n)}
      onMouseLeave={() => onHover?.(null)}
      className={`scroll-mt-24 rounded-2xl border bg-surface p-4 transition duration-300 ${
        active ? "border-accent shadow-card ring-2 ring-accent/20" : "border-line"
      } ${compact ? "w-[290px] shrink-0" : ""}`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums transition ${
            active ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent"
          }`}
        >
          {s.n}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-[15px] font-semibold leading-snug">{s.title}</h3>
          <p className="mt-1 truncate text-xs text-muted">
            {s.authors.join(", ")}
            {s.authors.length >= 3 ? " et al." : ""} · {formatDate(s.published)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
        {s.live ? (
          <span
            className="flex items-center gap-1 rounded-full bg-warn/15 px-2 py-0.5 font-medium text-warn"
            title="Trouvé en direct sur arXiv / Hugging Face : seul le résumé a été lu."
          >
            <Wifi className="size-3" /> hors base · résumé
          </span>
        ) : (
          <span className="rounded-full bg-sunken px-2 py-0.5 text-muted">§ {s.section}</span>
        )}
        {s.citations != null && s.citations > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-muted">
            <Quote className="size-3" /> {s.citations.toLocaleString("fr-FR")} citations
          </span>
        )}
        {s.upvotes != null && s.upvotes > 0 && (
          <span className="flex items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-muted">
            <ThumbsUp className="size-3" /> {s.upvotes}
          </span>
        )}
      </div>

      <p
        className={`mt-3 whitespace-pre-line text-[13px] leading-relaxed text-muted ${open ? "" : "line-clamp-4"}`}
      >
        {s.text}
      </p>
      <div className="mt-3 flex items-center gap-4 text-xs font-medium">
        {s.text.length > 260 && (
          <button type="button" onClick={() => setOpen((o) => !o)} className="text-muted hover:text-ink">
            {open ? "Réduire" : "Lire l'extrait"}
          </button>
        )}
        <a
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto flex items-center gap-1 text-accent hover:underline"
        >
          arXiv <ArrowUpRight className="size-3" />
        </a>
        <a
          href={s.pdf_url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-muted hover:text-ink"
        >
          <FileText className="size-3" /> PDF
        </a>
      </div>
    </article>
  );
});
