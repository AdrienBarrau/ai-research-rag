// Étapes cochées dans les guides, en localStorage (séparé de la progression FSRS).
import type { StorageLike } from "./progress";

export const GUIDES_KEY = "ai-rag:guides";
export const GUIDES_EVENT = "ai-rag:guides-change";

export interface GuideProgressV1 {
  version: 1;
  /** Clé : id du guide ; valeur : index des étapes faites, triés. */
  done: Record<string, number[]>;
}

export function emptyGuideProgress(): GuideProgressV1 {
  return { version: 1, done: {} };
}

export function loadGuideProgress(storage: StorageLike): GuideProgressV1 {
  try {
    const raw = storage.getItem(GUIDES_KEY);
    if (!raw) return emptyGuideProgress();
    const data = JSON.parse(raw) as unknown;
    if (typeof data !== "object" || data === null || (data as { version?: unknown }).version !== 1) {
      return emptyGuideProgress();
    }
    const done: Record<string, number[]> = {};
    const src = (data as { done?: unknown }).done;
    if (typeof src === "object" && src !== null) {
      for (const [k, v] of Object.entries(src)) {
        if (Array.isArray(v)) done[k] = v.filter((x): x is number => Number.isInteger(x) && x >= 0);
      }
    }
    return { version: 1, done };
  } catch {
    return emptyGuideProgress();
  }
}

export function saveGuideProgress(storage: StorageLike, p: GuideProgressV1): void {
  storage.setItem(GUIDES_KEY, JSON.stringify(p));
}

export function toggleStep(p: GuideProgressV1, guideId: string, step: number): GuideProgressV1 {
  const cur = p.done[guideId] ?? [];
  const next = cur.includes(step) ? cur.filter((s) => s !== step) : [...cur, step].sort((a, b) => a - b);
  return { version: 1, done: { ...p.done, [guideId]: next } };
}

/** Part (0–1) des étapes faites ; les index hors limites sont ignorés. */
export function completion(p: GuideProgressV1, guideId: string, nSteps: number): number {
  if (nSteps <= 0) return 0;
  const done = (p.done[guideId] ?? []).filter((s) => s < nSteps).length;
  return done / nSteps;
}
