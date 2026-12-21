// Répétition espacée (FSRS via ts-fsrs) sur les flashcards des notions.
import { Rating as Rating_, createEmptyCard, fsrs, generatorParameters, type Card, type Grade, type State } from "ts-fsrs";
import type { ProgressV1, StoredCard } from "./progress";

export function cardId(notionId: string, index: number): string {
  return `${notionId}#${index}`;
}

export function parseCardId(id: string): { notionId: string; index: number } {
  const i = id.lastIndexOf("#");
  return { notionId: id.slice(0, i), index: Number(id.slice(i + 1)) };
}

export function toStored(card: Card): StoredCard {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    ...(card.last_review ? { last_review: card.last_review.toISOString() } : {}),
  };
}

export function fromStored(c: StoredCard): Card {
  return {
    ...c,
    due: new Date(c.due),
    state: c.state as State,
    last_review: c.last_review ? new Date(c.last_review) : undefined,
  };
}

export function hasNotionCards(p: ProgressV1, notionId: string): boolean {
  return Object.keys(p.cards).some((id) => id.startsWith(`${notionId}#`));
}

/** Ajoute les cartes manquantes d'une notion (idempotent) ; renvoie le nombre ajouté. */
export function addNotionCards(p: ProgressV1, notionId: string, count: number, now: Date = new Date()): number {
  let added = 0;
  for (let i = 0; i < count; i++) {
    const id = cardId(notionId, i);
    if (p.cards[id]) continue;
    p.cards[id] = toStored(createEmptyCard(now));
    added++;
  }
  return added;
}

export type Rating = 1 | 2 | 3 | 4;

const scheduler = fsrs(generatorParameters({ enable_fuzz: false }));

export interface DueCard {
  cardId: string;
  notionId: string;
  index: number;
}

/** Cartes dues à `now`, de la plus en retard à la plus récente. */
export function dueCards(p: ProgressV1, now: Date = new Date()): DueCard[] {
  const t = now.getTime();
  return Object.entries(p.cards)
    .filter(([, c]) => Date.parse(c.due) <= t)
    .sort(([a, ca], [b, cb]) => Date.parse(ca.due) - Date.parse(cb.due) || a.localeCompare(b, "en", { numeric: true }))
    .map(([id]) => ({ cardId: id, ...parseCardId(id) }));
}

/** Note une carte (1 Encore, 2 Difficile, 3 Bien, 4 Facile) et la replanifie. */
export function rateCard(p: ProgressV1, id: string, rating: Rating, now: Date = new Date()): ProgressV1 {
  const stored = p.cards[id];
  if (!stored) return p;
  const { card } = scheduler.next(fromStored(stored), now, rating as Grade);
  p.cards[id] = toStored(card);
  p.log.push({ at: now.toISOString(), kind: "review", notion: parseCardId(id).notionId, value: rating });
  return p;
}

/** Échéance qu'aurait la carte pour chaque note (affichée sur les boutons). */
export function previewDue(p: ProgressV1, id: string, now: Date = new Date()): Record<Rating, Date> | null {
  const stored = p.cards[id];
  if (!stored) return null;
  const prev = scheduler.repeat(fromStored(stored), now);
  return {
    1: prev[Rating_.Again].card.due,
    2: prev[Rating_.Hard].card.due,
    3: prev[Rating_.Good].card.due,
    4: prev[Rating_.Easy].card.due,
  };
}

export function formatInterval(from: Date, to: Date): string {
  const min = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 45) return `${d} j`;
  const m = Math.round(d / 30);
  if (m < 12) return `${m} mois`;
  return `${Math.round(d / 365)} an${d >= 730 ? "s" : ""}`;
}
