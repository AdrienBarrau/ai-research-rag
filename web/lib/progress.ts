// Progression d'apprentissage, stockée localement (localStorage), versionnée.
// Toute donnée illisible ou d'une autre version est mise de côté puis réinitialisée :
// jamais d'écran blanc à cause d'un vieux format.

export const PROGRESS_KEY = "ai-rag:progress";
export const PROGRESS_EVENT = "ai-rag:progress-change";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface NotionProgress {
  /** Meilleur score au QCM (sur 5). */
  quizBest?: number;
  /** Meilleure note (0–4) par question ouverte ; null = pas encore tentée. */
  openScores?: (number | null)[];
  /** Fiche lue (ISO). */
  readAt?: string;
}

/** Carte FSRS sérialisée (dates en ISO) — compatible CardInput de ts-fsrs. */
export interface StoredCard {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
}

export interface LogEntry {
  at: string;
  kind: "quiz" | "open" | "review";
  notion: string;
  value: number;
}

export interface ProgressV1 {
  version: 1;
  notions: Record<string, NotionProgress>;
  /** Clé : `${notionId}#${index de la flashcard}`. */
  cards: Record<string, StoredCard>;
  log: LogEntry[];
}

const MAX_LOG = 500;

export function emptyProgress(): ProgressV1 {
  return { version: 1, notions: {}, cards: {}, log: [] };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isDate(v: unknown): v is string {
  return typeof v === "string" && !Number.isNaN(Date.parse(v));
}

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/** Une carte FSRS complète et cohérente : sinon ts-fsrs produirait des NaN ou lèverait. */
function isValidCard(c: unknown): c is StoredCard {
  return (
    isRecord(c) &&
    isDate(c.due) &&
    [c.stability, c.difficulty, c.scheduled_days, c.learning_steps, c.reps, c.lapses].every(isNum) &&
    (c.state === 0 || c.state === 1 || c.state === 2 || c.state === 3) &&
    (c.last_review === undefined || isDate(c.last_review))
  );
}

function isValid(v: unknown): v is ProgressV1 {
  return isRecord(v) && v.version === 1 && isRecord(v.notions) && isRecord(v.cards) && Array.isArray(v.log);
}

/** Écarte une à une les cartes abîmées plutôt que de perdre toute la progression. */
function sanitize(p: ProgressV1): ProgressV1 {
  const cards = Object.fromEntries(Object.entries(p.cards).filter(([, c]) => isValidCard(c)));
  return { ...p, cards };
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadProgress(storage: StorageLike | null = browserStorage()): ProgressV1 {
  if (!storage) return emptyProgress();
  let raw: string | null;
  try {
    raw = storage.getItem(PROGRESS_KEY);
  } catch {
    return emptyProgress();
  }
  if (raw === null) return emptyProgress();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isValid(parsed)) return sanitize(parsed);
  } catch {
    /* JSON corrompu */
  }
  try {
    storage.setItem(`${PROGRESS_KEY}:backup`, raw);
    storage.removeItem(PROGRESS_KEY);
  } catch {
    /* rien de plus à faire */
  }
  return emptyProgress();
}

export function saveProgress(p: ProgressV1, storage: StorageLike | null = browserStorage()): void {
  if (!storage) return;
  const trimmed = p.log.length > MAX_LOG ? { ...p, log: p.log.slice(-MAX_LOG) } : p;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(trimmed));
  } catch {
    return; // quota dépassé ou stockage interdit : la session continue sans persister
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PROGRESS_EVENT));
}

/** Applique une modification et la persiste ; renvoie la nouvelle progression. */
export function updateProgress(fn: (p: ProgressV1) => void): ProgressV1 {
  const p = loadProgress();
  fn(p);
  saveProgress(p);
  return p;
}

export function exportProgress(p: ProgressV1): string {
  return JSON.stringify(p, null, 2);
}

export function importProgress(json: string): ProgressV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("Fichier de progression illisible (JSON invalide).");
  }
  if (!isValid(parsed)) throw new Error("Ce fichier n'est pas une progression valide (version 1).");
  return sanitize(parsed);
}

export function countDue(p: ProgressV1, now: Date = new Date()): number {
  const t = now.getTime();
  return Object.values(p.cards).filter((c) => Date.parse(c.due) <= t).length;
}

/** Stabilité (jours) à partir de laquelle une carte est considérée acquise. */
const STABLE_DAYS = 21;

/**
 * Maîtrise d'une notion entre 0 et 1 : QCM 40 %, questions ouvertes 30 %,
 * flashcards 30 % (stabilité FSRS, sur `totalCards` si fourni).
 */
export function mastery(p: ProgressV1, notionId: string, totalCards?: number): number {
  const n = p.notions[notionId] ?? {};
  const quiz = Math.min(1, (n.quizBest ?? 0) / 5);
  const opens = n.openScores ?? [];
  const open = opens.length ? opens.reduce<number>((s, x) => s + (x ?? 0), 0) / (4 * Math.max(2, opens.length)) : 0;
  const cards = Object.entries(p.cards).filter(([id]) => id.startsWith(`${notionId}#`));
  const denom = totalCards ?? cards.length;
  const card = denom
    ? cards.reduce((s, [, c]) => s + Math.min(1, c.stability / STABLE_DAYS), 0) / denom
    : 0;
  return Math.min(1, 0.4 * quiz + 0.3 * open + 0.3 * card);
}

function notion(p: ProgressV1, id: string): NotionProgress {
  return (p.notions[id] ??= {});
}

export function recordQuiz(p: ProgressV1, notionId: string, score: number, now: Date = new Date()): void {
  const n = notion(p, notionId);
  n.quizBest = Math.max(n.quizBest ?? 0, score);
  p.log.push({ at: now.toISOString(), kind: "quiz", notion: notionId, value: score });
}

export function recordOpen(p: ProgressV1, notionId: string, idx: number, score: number, now: Date = new Date()): void {
  const n = notion(p, notionId);
  const scores = [...(n.openScores ?? [])];
  while (scores.length <= idx) scores.push(null);
  scores[idx] = Math.max(scores[idx] ?? 0, score);
  n.openScores = scores;
  p.log.push({ at: now.toISOString(), kind: "open", notion: notionId, value: score });
}

export function markRead(p: ProgressV1, notionId: string, now: Date = new Date()): void {
  const n = notion(p, notionId);
  n.readAt ??= now.toISOString();
}
