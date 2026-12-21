"use client";

import { AlertTriangle, ArrowUpRight, FlaskConical, Lightbulb, Link2, MessageSquareText, ScrollText, Sigma } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Markdown } from "@/components/Markdown";
import type { Sheet as SheetData } from "@/lib/types";

export interface NotionLink {
  domain: string;
  title: string;
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="scroll-mt-28">
      <h2 className="flex items-center gap-2.5 font-serif text-xl font-semibold tracking-tight">
        <span className="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent">{icon}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Sheet({ sheet, links }: { sheet: SheetData; links: Record<string, NotionLink> }) {
  return (
    <div className="space-y-12">
      <Section icon={<Lightbulb className="size-4" />} title="L'intuition">
        <Markdown>{sheet.intuition_md}</Markdown>
      </Section>

      <Section icon={<Sigma className="size-4" />} title="Le formalisme">
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <Markdown>{sheet.formalism_md}</Markdown>
        </div>
      </Section>

      <Section icon={<FlaskConical className="size-4" />} title="Un exemple">
        <Markdown>{sheet.example_md}</Markdown>
      </Section>

      <Section icon={<AlertTriangle className="size-4" />} title="Pièges classiques">
        <ul className="space-y-2.5">
          {sheet.pitfalls.map((p, i) => (
            <li key={i} className="flex gap-3 rounded-xl border border-line bg-surface px-4 py-3">
              <span className="mt-0.5 font-serif text-sm font-semibold text-accent">{i + 1}</span>
              <Markdown className="flex-1 text-[15px]">{p}</Markdown>
            </li>
          ))}
        </ul>
      </Section>

      {sheet.connections.length > 0 && (
        <Section icon={<Link2 className="size-4" />} title="Liens avec d'autres notions">
          <ul className="grid gap-3 sm:grid-cols-2">
            {sheet.connections.map((c) => {
              const target = links[c.id];
              const inner = (
                <>
                  <span className="font-medium">{target?.title ?? c.id}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">{c.why}</span>
                </>
              );
              return (
                <li key={c.id}>
                  {target ? (
                    <Link
                      href={`/apprendre/${target.domain}/${c.id}`}
                      className="block h-full rounded-xl border border-line bg-surface px-4 py-3 transition hover:border-accent/50"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div className="h-full rounded-xl border border-line px-4 py-3">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <Section icon={<ScrollText className="size-4" />} title="Les papiers à connaître">
        <ul className="space-y-3">
          {sheet.papers.map((p) => (
            <li key={p.arxiv_id} className="rounded-xl border border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="font-serif font-semibold">{p.title}</span>
                <span className="font-mono text-xs text-muted">
                  {p.year} · {p.arxiv_id}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted">{p.why}</p>
              <div className="mt-2 flex gap-4 text-sm font-medium">
                <Link
                  href={`/recherche?q=${encodeURIComponent(`Explique l'article « ${p.title} » (${p.year}) : idée clé, méthode, résultats et limites.`)}`}
                  className="flex items-center gap-1.5 text-accent hover:underline"
                >
                  <MessageSquareText className="size-4" /> Interroger
                </Link>
                <a
                  href={`https://arxiv.org/abs/${p.arxiv_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-muted hover:text-ink"
                >
                  arXiv <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
