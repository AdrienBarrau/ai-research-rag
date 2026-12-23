import { ArrowLeft, ArrowRight, CalendarCheck, CircleCheck, Clock, ExternalLink, Lightbulb, Wallet, Wrench } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Markdown } from "@/components/Markdown";
import { GuideRing } from "@/components/guides/GuideProgress";
import { StepDoneButton, StepToggle } from "@/components/guides/StepToggle";
import { notionMeta } from "@/lib/content";
import { getGuide, getTrack, getTracks, guideNeighbors } from "@/lib/guides";

const LEVEL: Record<string, string> = { debutant: "Débutant", intermediaire: "Intermédiaire" };

export function generateStaticParams() {
  return getTracks().flatMap((t) => t.guides.map((g) => ({ parcours: t.id, guide: g })));
}

export async function generateMetadata({ params }: PageProps<"/guides/[parcours]/[guide]">): Promise<Metadata> {
  const { guide } = await params;
  const g = getGuide(guide);
  return g ? { title: g.title, description: g.summary } : {};
}

function frenchDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export default function GuidePage({ params }: PageProps<"/guides/[parcours]/[guide]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
      <Suspense fallback={<div className="h-[60vh] animate-pulse rounded-3xl bg-sunken/70" aria-busy />}>
        <GuideBody params={params} />
      </Suspense>
    </div>
  );
}

async function GuideBody({ params }: { params: PageProps<"/guides/[parcours]/[guide]">["params"] }) {
  const { parcours, guide: guideId } = await params;
  const track = getTrack(parcours);
  const guide = getGuide(guideId);
  if (!track || !guide || guide.track !== track.id || !track.guides.includes(guide.id)) notFound();
  const index = track.guides.indexOf(guide.id);
  const { prev, next } = guideNeighbors(track, guide.id);
  const prevGuide = prev ? getGuide(prev) : null;
  const nextGuide = next ? getGuide(next) : null;
  const notions = guide.related_notions.flatMap((id) => {
    const m = notionMeta(id);
    return m ? [{ id, title: m.notion.title, domain: m.domain.id }] : [];
  });

  return (
    <article>
      <nav className="flex flex-wrap items-center gap-1 text-sm text-muted" aria-label="Fil d'Ariane">
        <Link href="/guides" className="hover:text-ink">
          Guides
        </Link>
        <span aria-hidden>/</span>
        <Link href={`/guides/${track.id}`} className="hover:text-ink">
          {track.title}
        </Link>
        <span aria-hidden>/</span>
        <span>Guide {index + 1}</span>
      </nav>

      <header className="animate-rise mt-6">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-serif text-[34px] font-semibold leading-[1.1] tracking-tight sm:text-[42px]">
            {guide.title}
          </h1>
          <span className="mt-1 hidden sm:block">
            <GuideRing guideId={guide.id} steps={guide.steps.length} size={52} />
          </span>
        </div>
        <p className="mt-4 text-lg leading-relaxed text-muted">{guide.summary}</p>
        <div className="mt-5 flex flex-wrap gap-2 text-[13px]">
          {[
            { icon: Clock, text: `${guide.minutes} min` },
            { icon: Wallet, text: guide.cost },
            { icon: Lightbulb, text: LEVEL[guide.level] },
            { icon: CalendarCheck, text: `Vérifié le ${frenchDate(guide.verified)}` },
          ].map(({ icon: Icon, text }) => (
            <span key={text} className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-muted">
              <Icon className="size-3.5" /> {text}
            </span>
          ))}
        </div>
      </header>

      <section className="mt-10 rounded-3xl border border-accent/30 bg-accent-soft/60 p-6">
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Objectif</h2>
        <Markdown className="mt-2 text-[15.5px]">{guide.goal_md}</Markdown>
        <h2 className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-accent">Ce qu&apos;il te faut</h2>
        <ul className="mt-2 space-y-1.5 text-[15px]">
          {guide.needs.map((n) => (
            <li key={n} className="flex gap-2.5">
              <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
              <span>{n}</span>
            </li>
          ))}
        </ul>
      </section>

      <ol className="relative mt-12 space-y-10">
        <span className="absolute bottom-4 left-[19px] top-4 w-px bg-line" aria-hidden />
        {guide.steps.map((s, i) => (
          <li key={i} id={`etape-${i + 1}`} className="relative flex scroll-mt-24 gap-4 sm:gap-5">
            <StepToggle guideId={guide.id} index={i} />
            <div className="min-w-0 flex-1 pt-1.5">
              <h2 className="font-serif text-[22px] font-semibold leading-snug tracking-tight">{s.title}</h2>
              <Markdown className="mt-3" copyCode>
                {s.body_md}
              </Markdown>
              {s.check && (
                <p className="mt-4 flex gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-[14.5px]">
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-[var(--good)]" aria-hidden />
                  <span>
                    <strong className="font-semibold">Ça marche si…</strong> {s.check}
                  </span>
                </p>
              )}
              <StepDoneButton guideId={guide.id} index={i} />
            </div>
          </li>
        ))}
      </ol>

      {guide.troubleshooting.length > 0 && (
        <section className="mt-14">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-tight">
            <Wrench className="size-5 text-accent" /> Dépannage
          </h2>
          <div className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
            {guide.troubleshooting.map((t) => (
              <details key={t.problem} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">
                  <span className="flex items-start justify-between gap-3">
                    {t.problem}
                    <span className="text-muted transition group-open:rotate-45" aria-hidden>
                      +
                    </span>
                  </span>
                </summary>
                <Markdown className="mt-3 text-[15px]" copyCode>
                  {t.fix_md}
                </Markdown>
              </details>
            ))}
          </div>
        </section>
      )}

      <section className="mt-12 rounded-3xl border border-line bg-surface p-6">
        <h2 className="font-serif text-xl font-semibold">À retenir</h2>
        <ul className="mt-3 space-y-2 text-[15px]">
          {guide.takeaways.map((t) => (
            <li key={t} className="flex gap-2.5">
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
              <span>{t}</span>
            </li>
          ))}
        </ul>
        {notions.length > 0 && (
          <>
            <h3 className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
              La théorie derrière, dans Apprendre
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {notions.map((n) => (
                <Link
                  key={n.id}
                  href={`/apprendre/${n.domain}/${n.id}`}
                  className="rounded-full border border-line px-3 py-1 text-[13px] transition hover:border-accent hover:text-accent"
                >
                  {n.title}
                </Link>
              ))}
            </div>
          </>
        )}
        {guide.links.length > 0 && (
          <>
            <h3 className="mt-6 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Liens utiles</h3>
            <ul className="mt-2 space-y-1.5 text-[14.5px]">
              {guide.links.map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-accent hover:underline"
                  >
                    {l.label} <ExternalLink className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <nav className="mt-12 grid gap-3 sm:grid-cols-2" aria-label="Guides voisins">
        {prevGuide ? (
          <Link
            href={`/guides/${track.id}/${prevGuide.id}`}
            className="group rounded-2xl border border-line p-4 transition hover:border-accent/50"
          >
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <ArrowLeft className="size-3.5" /> Guide précédent
            </span>
            <span className="mt-1 block font-serif font-semibold">{prevGuide.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {nextGuide && (
          <Link
            href={`/guides/${track.id}/${nextGuide.id}`}
            className="group rounded-2xl border border-line p-4 text-right transition hover:border-accent/50"
          >
            <span className="flex items-center justify-end gap-1.5 text-xs text-muted">
              Guide suivant <ArrowRight className="size-3.5" />
            </span>
            <span className="mt-1 block font-serif font-semibold">{nextGuide.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
