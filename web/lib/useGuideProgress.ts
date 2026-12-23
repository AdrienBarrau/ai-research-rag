"use client";

import { useSyncExternalStore } from "react";
import {
  GUIDES_EVENT,
  GUIDES_KEY,
  emptyGuideProgress,
  loadGuideProgress,
  saveGuideProgress,
  toggleStep,
  type GuideProgressV1,
} from "./guideProgress";

let cachedRaw: string | null | undefined;
let cached: GuideProgressV1 = emptyGuideProgress();
const SERVER_SNAPSHOT = emptyGuideProgress();

function snapshot(): GuideProgressV1 {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(GUIDES_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = loadGuideProgress(window.localStorage);
  }
  return cached;
}

function subscribe(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === GUIDES_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(GUIDES_EVENT, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(GUIDES_EVENT, cb);
  };
}

/** Étapes cochées des guides, réactives ; `ready` est faux au rendu serveur. */
export function useGuideProgress(): { progress: GuideProgressV1; ready: boolean } {
  const progress = useSyncExternalStore(subscribe, snapshot, () => SERVER_SNAPSHOT);
  return { progress, ready: progress !== SERVER_SNAPSHOT };
}

export function toggleGuideStep(guideId: string, step: number): void {
  try {
    saveGuideProgress(window.localStorage, toggleStep(loadGuideProgress(window.localStorage), guideId, step));
    window.dispatchEvent(new Event(GUIDES_EVENT));
  } catch {
    // stockage indisponible (navigation privée stricte) : on ignore
  }
}
