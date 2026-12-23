"use client";

import { completion } from "@/lib/guideProgress";
import { useGuideProgress } from "@/lib/useGuideProgress";
import { MasteryRing } from "../learn/MasteryRing";

/** Anneau d'avancement d'un guide (étapes cochées / total). */
export function GuideRing({ guideId, steps, size = 46 }: { guideId: string; steps: number; size?: number }) {
  const { progress, ready } = useGuideProgress();
  const v = ready ? completion(progress, guideId, steps) : 0;
  return <MasteryRing value={v} size={size} name="Avancement" />;
}

/** « 3 / 7 guides terminés » pour un parcours. */
export function TrackProgress({ guides }: { guides: { id: string; steps: number }[] }) {
  const { progress, ready } = useGuideProgress();
  if (!ready) return null;
  const finished = guides.filter((g) => completion(progress, g.id, g.steps) === 1).length;
  const started = guides.some((g) => completion(progress, g.id, g.steps) > 0);
  if (!started) return null;
  return (
    <span className="text-sm text-muted">
      <strong className="font-semibold text-ink tabular-nums">{finished}</strong> / {guides.length} guides terminés
    </span>
  );
}
