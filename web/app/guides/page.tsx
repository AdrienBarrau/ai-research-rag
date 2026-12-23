import { ArrowRight, Clock, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TrackProgress } from "@/components/guides/GuideProgress";
import { DomainIcon } from "@/components/learn/DomainIcon";
import { getTracks, trackGuides } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Guides pratiques",
  description: "Utiliser les IA au quotidien, gratuitement sur ton PC, et débuter en robotique avec un LLM et du RL.",
};

function hours(minutes: number): string {
  const h = Math.round(minutes / 30) / 2;
  return `${String(h).replace(".", ",")} h`;
}

export default function GuidesPage() {
  const tracks = getTracks().map((t) => ({ ...t, items: trackGuides(t) }));

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pt-16">
      <header className="animate-rise max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-accent">Guides pratiques</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Passer à la pratique</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          Des parcours pas à pas, chaque étape avec sa vérification « ça marche si… » et son dépannage. Les outils et
          les prix sont vérifiés à la date indiquée sur chaque guide ; tout le logiciel est gratuit.
        </p>
      </header>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {tracks.map((t, i) => {
          const minutes = t.items.reduce((s, g) => s + g.minutes, 0);
          return (
            <Link
              key={t.id}
              href={`/guides/${t.id}`}
              style={{ animationDelay: `${80 * (i + 1)}ms` }}
              className="animate-rise group flex flex-col rounded-3xl border border-line bg-surface p-7 shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent/50 sm:p-8"
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent transition group-hover:bg-accent group-hover:text-accent-ink">
                <DomainIcon name={t.icon} className="size-6" />
              </span>
              <h2 className="mt-6 font-serif text-[28px] font-semibold leading-tight tracking-tight">{t.title}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{t.tagline}</p>
              <ol className="mt-6 space-y-2 text-[14.5px]">
                {t.items.map((g, n) => (
                  <li key={g.id} className="flex gap-3">
                    <span className="mt-px w-5 shrink-0 text-right font-serif font-semibold text-muted tabular-nums">
                      {n + 1}
                    </span>
                    <span>{g.title}</span>
                  </li>
                ))}
              </ol>
              <span className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-7 text-sm text-muted">
                <span className="flex items-center gap-1.5">
                  <Clock className="size-4" /> {t.items.length} guides · {hours(minutes)}
                </span>
                <span className="flex items-center gap-1.5">
                  <Wallet className="size-4" /> {t.budget}
                </span>
                <TrackProgress guides={t.items.map((g) => ({ id: g.id, steps: g.steps.length }))} />
                <span className="ml-auto flex items-center gap-2 font-semibold text-accent">
                  Commencer <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
