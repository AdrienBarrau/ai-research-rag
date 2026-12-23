"use client";

import { Check } from "lucide-react";
import { toggleGuideStep, useGuideProgress } from "@/lib/useGuideProgress";

/** Pastille numérotée d'une étape, qui se coche quand l'étape est faite. */
export function StepToggle({ guideId, index }: { guideId: string; index: number }) {
  const { progress, ready } = useGuideProgress();
  const done = ready && (progress.done[guideId] ?? []).includes(index);
  return (
    <button
      type="button"
      onClick={() => toggleGuideStep(guideId, index)}
      aria-pressed={done}
      aria-label={done ? `Étape ${index + 1} faite, décocher` : `Marquer l'étape ${index + 1} comme faite`}
      title={done ? "Fait" : "Marquer comme fait"}
      className={`relative z-10 grid size-10 shrink-0 place-items-center rounded-full border font-serif text-[17px] font-semibold transition ${
        done
          ? "border-accent bg-accent text-accent-ink"
          : "border-line bg-surface text-muted hover:border-accent hover:text-accent"
      }`}
    >
      {done ? <Check className="size-5" strokeWidth={2.5} /> : index + 1}
    </button>
  );
}

/** Bouton « J'ai fini cette étape » en bas d'une étape. */
export function StepDoneButton({ guideId, index }: { guideId: string; index: number }) {
  const { progress, ready } = useGuideProgress();
  const done = ready && (progress.done[guideId] ?? []).includes(index);
  return (
    <button
      type="button"
      onClick={() => toggleGuideStep(guideId, index)}
      aria-pressed={done}
      className={`mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition ${
        done ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent hover:text-accent"
      }`}
    >
      <Check className="size-3.5" /> {done ? "Étape faite" : "J'ai fait cette étape"}
    </button>
  );
}
