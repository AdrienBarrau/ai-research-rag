import type { Metadata } from "next";
import { DomainCard } from "@/components/learn/DomainCard";
import { ProgressBackup } from "@/components/learn/ProgressBackup";
import { getCurriculum, notionSummaries } from "@/lib/content";

export const metadata: Metadata = {
  title: "Apprendre",
  description: "Les notions clés de l'IA, des fondamentaux aux agents : fiches, quiz, tuteur et révisions.",
};

export default function LearnPage() {
  const domains = getCurriculum().map((d) => ({ ...d, summaries: notionSummaries(d) }));
  const total = domains.reduce((s, d) => s + d.notions.length, 0);
  const ready = domains.reduce((s, d) => s + d.summaries.filter((n) => n.available).length, 0);
  // Domaines avec contenu d'abord, l'ordre du curriculum ensuite.
  const sorted = [...domains].sort(
    (a, b) => Number(b.summaries.some((n) => n.available)) - Number(a.summaries.some((n) => n.available)),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pt-16">
      <header className="animate-rise max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-accent">Apprendre & réviser</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">La carte des notions</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          {domains.length} domaines, {total} notions reliées par leurs prérequis. Chaque fiche : l&apos;intuition, le
          formalisme, un exemple, les pièges, puis un quiz et des questions ouvertes corrigées. {ready} fiches sont
          prêtes, les autres arrivent.
        </p>
      </header>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted.map((d, i) => (
          <DomainCard
            key={d.id}
            id={d.id}
            title={d.title}
            tagline={d.tagline}
            icon={d.icon}
            notions={d.summaries.map(({ id, available, cards }) => ({ id, available, cards }))}
            index={i}
          />
        ))}
      </div>

      <div className="mt-10">
        <ProgressBackup />
      </div>
    </div>
  );
}
