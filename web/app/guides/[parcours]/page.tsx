import { ArrowLeft, ChevronRight, Clock, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Markdown } from "@/components/Markdown";
import { GuideRing, TrackProgress } from "@/components/guides/GuideProgress";
import { DomainIcon } from "@/components/learn/DomainIcon";
import { getTrack, getTracks, trackGuides } from "@/lib/guides";

const LEVEL: Record<string, string> = { debutant: "Débutant", intermediaire: "Intermédiaire" };

export function generateStaticParams() {
  return getTracks().map((t) => ({ parcours: t.id }));
}

export async function generateMetadata({ params }: PageProps<"/guides/[parcours]">): Promise<Metadata> {
  const { parcours } = await params;
  const t = getTrack(parcours);
  return t ? { title: t.title, description: t.tagline } : {};
}

export default function TrackPage({ params }: PageProps<"/guides/[parcours]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
      <Link href="/guides" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Tous les guides
      </Link>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-3xl bg-sunken/70" aria-busy />}>
        <TrackBody params={params} />
      </Suspense>
    </div>
  );
}

async function TrackBody({ params }: { params: PageProps<"/guides/[parcours]">["params"] }) {
  const { parcours } = await params;
  const track = getTrack(parcours);
  if (!track) notFound();
  const guides = trackGuides(track);

  return (
    <>
      <header className="animate-rise mt-6 flex items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
          <DomainIcon name={track.icon} className="size-7" />
        </span>
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{track.title}</h1>
          <p className="mt-2 text-muted">{track.tagline}</p>
          <p className="mt-1">
            <TrackProgress guides={guides.map((g) => ({ id: g.id, steps: g.steps.length }))} />
          </p>
        </div>
      </header>

      <Markdown className="mt-8 text-[15.5px]">{track.intro_md}</Markdown>

      <ol className="relative mt-10 space-y-3">
        <span className="absolute bottom-6 left-[27px] top-6 w-px bg-line" aria-hidden />
        {guides.map((g, i) => (
          <li key={g.id}>
            <Link
              href={`/guides/${track.id}/${g.id}`}
              className="group flex gap-4 rounded-2xl border border-line bg-surface p-3 pr-4 transition hover:border-accent/50 hover:shadow-card"
            >
              <span className="relative z-10 grid size-[54px] shrink-0 place-items-center rounded-full border border-line bg-surface">
                <GuideRing guideId={g.id} steps={g.steps.length} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Guide {i + 1}</span>
                <span className="block font-serif text-[17px] font-semibold leading-snug">{g.title}</span>
                <span className="mt-1 block text-sm leading-relaxed text-muted">{g.summary}</span>
                <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span>{LEVEL[g.level]}</span>
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" /> {g.minutes} min
                  </span>
                  <span className="flex items-center gap-1">
                    <Wallet className="size-3" /> {g.cost}
                  </span>
                  <span>{g.steps.length} étapes</span>
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 self-center text-muted transition group-hover:translate-x-0.5 group-hover:text-accent" />
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
