"use client";

import { useSyncExternalStore } from "react";
import { PROGRESS_EVENT, PROGRESS_KEY, emptyProgress, loadProgress, type ProgressV1 } from "./progress";

let cachedRaw: string | null | undefined;
let cached: ProgressV1 = emptyProgress();
const SERVER_SNAPSHOT = emptyProgress();

function snapshot(): ProgressV1 {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(PROGRESS_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = loadProgress();
  }
  return cached;
}

function subscribe(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PROGRESS_KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PROGRESS_EVENT, cb);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PROGRESS_EVENT, cb);
  };
}

/**
 * Progression courante, réactive (onglets multiples inclus).
 * `ready` est faux pendant le rendu serveur / l'hydratation.
 */
export function useProgress(): { progress: ProgressV1; ready: boolean } {
  const progress = useSyncExternalStore(subscribe, snapshot, () => SERVER_SNAPSHOT);
  return { progress, ready: progress !== SERVER_SNAPSHOT };
}
