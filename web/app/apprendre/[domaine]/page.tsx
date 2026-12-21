import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DomainIcon } from "@/components/learn/DomainIcon";
import { NotionList } from "@/components/learn/NotionList";
import { getCurriculum, getDomain, notionSummaries } from "@/lib/content";

export function generateStaticParams() {
  return getCurriculum().map((d) => ({ domaine: d.id }));
}

export async function generateMetadata({ params }: PageProps<"/apprendre/[domaine]">): Promise<Metadata> {
  const { domaine } = await params;
  const d = getDomain(domaine);
  return d ? { title: d.title, description: d.tagline } : {};
}

export default function DomainPage({ params }: PageProps<"/apprendre/[domaine]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
      <Link href="/apprendre" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Tous les domaines
      </Link>
      <Suspense
        fallback={
          <div className="mt-6 animate-pulse" aria-busy>
            <div className="h-14 w-2/3 rounded-2xl bg-sunken" />
            <div className="mt-10 space-y-3">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-24 rounded-2xl bg-sunken/70" />
              ))}
            </div>
          </div>
        }
      >
        <DomainBody params={params} />
      </Suspense>
    </div>
  );
}

async function DomainBody({ params }: { params: PageProps<"/apprendre/[domaine]">["params"] }) {
  const { domaine } = await params;
  const domain = getDomain(domaine);
  if (!domain) notFound();
  const notions = notionSummaries(domain);
  const titles = Object.fromEntries(getCurriculum().flatMap((d) => d.notions.map((n) => [n.id, n.title])));
  const ready = notions.filter((n) => n.available).length;

  return (
    <>
      <header className="animate-rise mt-6 flex items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
          <DomainIcon name={domain.icon} className="size-7" />
        </span>
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{domain.title}</h1>
          <p className="mt-2 text-muted">{domain.tagline}</p>
          <p className="mt-1 text-sm text-muted">
            {notions.length} notions · {ready} fiche{ready > 1 ? "s" : ""} prête{ready > 1 ? "s" : ""} · dans
            l&apos;ordre conseillé
          </p>
        </div>
      </header>
      <div className="mt-10">
        <NotionList domainId={domain.id} notions={notions} titles={titles} />
      </div>
    </>
  );
}
