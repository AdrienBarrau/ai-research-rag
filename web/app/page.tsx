import { GraduationCap, Telescope } from "lucide-react";
import { DueCounter } from "@/components/DueCounter";
import { ModeCard } from "@/components/ModeCard";
import { WeekStrip } from "@/components/WeekStrip";
import { availableNotionIds, getCurriculum } from "@/lib/content";

function SearchPreview() {
  return (
    <div className="rounded-2xl border border-line bg-paper/70 p-4 text-[13.5px] leading-relaxed">
      <p className="font-medium">Pourquoi InfoNCE a-t-il besoin de beaucoup de négatifs ?</p>
      <p className="mt-2 text-muted">
        La perte est une borne inférieure de l&apos;information mutuelle, plafonnée par log N{" "}
        <span className="rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">1</span> ; MoCo
        contourne la taille du batch avec une file de négatifs{" "}
        <span className="rounded-full bg-accent-soft px-1.5 text-[11px] font-semibold text-accent">2</span>.
      </p>
    </div>
  );
}

function LearnPreview() {
  return (
    <div className="flex gap-2 text-[12.5px]">
      {["Fiche", "Flashcards", "QCM", "Question ouverte", "Tuteur"].map((s, i) => (
        <span
          key={s}
          className={`rounded-full border px-2.5 py-1 ${
            i === 0 ? "border-accent bg-accent-soft text-accent" : "border-line bg-paper/70 text-muted"
          }`}
        >
          {s}
        </span>
      ))}
    </div>
  );
}

export default function Home() {
  const domains = getCurriculum();
  const notionCount = domains.reduce((s, d) => s + d.notions.length, 0);
  const written = availableNotionIds().size;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pt-20">
      <section className="animate-rise max-w-4xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-accent">Recherche & apprentissage en IA</p>
        <h1 className="mt-4 font-serif text-[40px] font-semibold leading-[1.08] tracking-tight sm:text-[56px]">
          Comprendre la recherche en IA,
          <br />
          <span className="italic text-accent">et la retenir.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
          Pose tes questions à des milliers d&apos;articles de recherche, la plupart lus en texte intégral, avec des réponses sourcées. Ou
          apprends les notions clés, des fondamentaux aux agents, et révise-les jusqu&apos;à ce qu&apos;elles tiennent.
        </p>
      </section>

      <section className="mt-12 grid gap-6 lg:grid-cols-2">
        <ModeCard
          href="/recherche"
          eyebrow="Mode 1"
          title="Explorer la recherche"
          description="Un assistant qui lit les articles pour toi et cite chaque affirmation."
          points={[
            "Papiers fondateurs les plus cités et actualité quotidienne",
            "Réponses en français, sources cliquables [1] [2]",
            "Filtrer par période ou par domaine",
          ]}
          cta="Poser une question"
          icon={<Telescope className="size-5" />}
          preview={<SearchPreview />}
          delay={80}
        />
        <ModeCard
          href="/apprendre"
          eyebrow="Mode 2"
          title="Apprendre & réviser"
          description={`${domains.length} domaines, ${notionCount} notions, du perceptron aux agents.`}
          points={[
            "Fiches claires : intuition, formalisme, exemple, pièges",
            "QCM, questions ouvertes corrigées, tuteur à la demande",
            "Répétition espacée pour ne pas oublier",
          ]}
          cta="Choisir une notion"
          icon={<GraduationCap className="size-5" />}
          preview={<LearnPreview />}
          delay={160}
        />
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto]">
        <DueCounter />
        <div className="flex items-center gap-6 rounded-2xl border border-dashed border-line px-5 py-4 text-sm text-muted">
          <span>
            <strong className="font-serif text-lg text-ink">{domains.length}</strong> domaines
          </span>
          <span>
            <strong className="font-serif text-lg text-ink">{notionCount}</strong> notions
          </span>
          <span>
            <strong className="font-serif text-lg text-ink">{written}</strong> fiches prêtes
          </span>
        </div>
      </section>

      <WeekStrip />
    </div>
  );
}
