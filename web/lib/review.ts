// Répétition espacée (FSRS via ts-fsrs) sur les flashcards des notions.
import { createEmptyCard, type Card } from "ts-fsrs";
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
