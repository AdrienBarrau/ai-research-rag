import { GraduationCap, Telescope, Wrench } from "lucide-react";
import { DueCounter } from "@/components/DueCounter";
import { ModeCard } from "@/components/ModeCard";
import { WeekStrip } from "@/components/WeekStrip";
import { availableNotionIds, getCurriculum } from "@/lib/content";
import { getTracks } from "@/lib/guides";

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

function GuidesPreview() {
  return (
    <div className="space-y-1.5 text-[12.5px]">
      {["Un LLM gratuit sur ton PC", "Un agent qui agit, en sécurité", "Un robot qui apprend par RL"].map((s, i) => (
        <div key={s} className="flex items-center gap-2 rounded-xl border border-line bg-paper/70 px-3 py-1.5">
          <span
            className={`grid size-5 shrink-0 place-items-center rounded-full text-[10.5px] font-semibold ${
              i === 0 ? "bg-accent text-accent-ink" : "border border-line text-muted"
            }`}
          >
            {i === 0 ? "✓" : i + 1}
          </span>
          <span className={i === 0 ? "text-ink" : "text-muted"}>{s}</span>
        </div>
      ))}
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
  const tracks = getTracks();
  const guideCount = tracks.reduce((s, t) => s + t.guides.length, 0);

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
          Pose tes questions à des milliers d&apos;articles de recherche, la plupart lus en texte intégral, avec des réponses sourcées.
          Apprends les notions clés et révise-les jusqu&apos;à ce qu&apos;elles tiennent. Puis passe à la pratique : des IA
          gratuites qui travaillent sur ton PC, et un petit robot qui apprend.
        </p>
      </section>

      <section className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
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
        <ModeCard
          href="/guides"
          eyebrow="Mode 3"
          title="Passer à la pratique"
          description={`${tracks.length} parcours, ${guideCount} guides pas à pas, tout le logiciel gratuit.`}
          points={[
            "Mode d'emploi des IA : LLM local, documents, automatisations, agents",
            "Débuter en robotique : robot à ~70 €, cerveau LLM, RL",
            "Chaque étape avec sa vérification et son dépannage",
          ]}
          cta="Choisir un parcours"
          icon={<Wrench className="size-5" />}
          preview={<GuidesPreview />}
          delay={240}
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
