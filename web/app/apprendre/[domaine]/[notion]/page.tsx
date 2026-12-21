import { ArrowUpRight, ChevronRight, Clock, Lock, MessageSquareText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DraftBadge } from "@/components/learn/DraftBadge";
import { NotionView } from "@/components/learn/NotionView";
import type { NotionLink } from "@/components/learn/Sheet";
import { getCurriculum, getNotion, notionMeta } from "@/lib/content";

const LEVEL: Record<string, string> = { intro: "Introduction", intermediaire: "Intermédiaire", avance: "Avancé" };

export function generateStaticParams() {
  return getCurriculum().flatMap((d) => d.notions.map((n) => ({ domaine: d.id, notion: n.id })));
}

export async function generateMetadata({ params }: PageProps<"/apprendre/[domaine]/[notion]">): Promise<Metadata> {
  const { notion } = await params;
  const meta = notionMeta(notion);
  return meta ? { title: meta.notion.title, description: meta.notion.summary } : {};
}

function NotionSkeleton() {
  return (
    <div className="animate-pulse" aria-busy>
      <div className="h-4 w-48 rounded bg-sunken" />
      <div className="mt-8 h-11 w-3/4 rounded-lg bg-sunken" />
      <div className="mt-4 h-5 w-full rounded bg-sunken" />
      <div className="mt-2 h-5 w-2/3 rounded bg-sunken" />
      <div className="mt-12 h-64 rounded-3xl bg-sunken/70" />
    </div>
  );
}

export default function NotionPage({ params }: PageProps<"/apprendre/[domaine]/[notion]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
      <Suspense fallback={<NotionSkeleton />}>
        <NotionBody params={params} />
      </Suspense>
    </div>
  );
}

async function NotionBody({ params }: { params: PageProps<"/apprendre/[domaine]/[notion]">["params"] }) {
  const { domaine, notion: notionId } = await params;
  const meta = notionMeta(notionId);
  if (!meta || meta.domain.id !== domaine) notFound();
  const { domain, notion: ref } = meta;
  const content = getNotion(notionId);

  const links: Record<string, NotionLink> = Object.fromEntries(
    getCurriculum().flatMap((d) => d.notions.map((n) => [n.id, { domain: d.id, title: n.title }])),
  );

  return (
    <>
      <nav className="flex flex-wrap items-center gap-1 text-sm text-muted" aria-label="Fil d'Ariane">
        <Link href="/apprendre" className="hover:text-ink">
          Apprendre
        </Link>
        <ChevronRight className="size-3.5" />
        <Link href={`/apprendre/${domain.id}`} className="hover:text-ink">
          {domain.title}
        </Link>
      </nav>

      <header className="animate-rise mt-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {content && <span className="rounded-full bg-sunken px-2 py-0.5">{LEVEL[content.level]}</span>}
          {content && (
            <span className="flex items-center gap-1">
              <Clock className="size-3" /> {content.minutes} min
            </span>
          )}
          {content?.status === "draft" && <DraftBadge />}
        </div>
        <h1 className="mt-3 font-serif text-[34px] font-semibold leading-tight tracking-tight sm:text-[44px]">
          {ref.title}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-muted">{content?.summary ?? ref.summary}</p>
        {ref.prerequisites.length > 0 && (
          <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Prérequis :</span>
            {ref.prerequisites.map((p) => (
              <Link
                key={p}
                href={links[p] ? `/apprendre/${links[p].domain}/${p}` : "#"}
                className="rounded-full border border-line bg-surface px-2.5 py-0.5 transition hover:border-accent/50"
              >
                {links[p]?.title ?? p}
              </Link>
            ))}
          </p>
        )}
      </header>

      {content ? (
        <NotionView notion={content} links={links} />
      ) : (
        <section className="mt-10 rounded-3xl border border-dashed border-line p-7">
          <p className="flex items-center gap-2 font-serif text-lg font-semibold">
            <Lock className="size-4 text-muted" /> Fiche bientôt disponible
          </p>
          <p className="mt-2 text-muted">
            Cette notion n&apos;est pas encore rédigée. En attendant, tu peux interroger la recherche ou lire ses papiers
            fondateurs.
          </p>
          <Link
            href={`/recherche?q=${encodeURIComponent(`Explique la notion « ${ref.title} » : intuition, formalisme et papiers clés.`)}`}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90"
          >
            <MessageSquareText className="size-4" /> Interroger la recherche
          </Link>
          {ref.key_papers.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2 text-sm">
              {ref.key_papers.map((id) => (
                <li key={id}>
                  <a
                    href={`https://arxiv.org/abs/${id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 rounded-full border border-line px-3 py-1 font-mono text-xs text-muted hover:text-ink"
                  >
                    arXiv {id} <ArrowUpRight className="size-3" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
