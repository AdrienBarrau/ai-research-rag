// Logique pure du mode Recherche (testée à part de l'UI).
import type { ChatMessage, Source } from "./types";

export type Period = "all" | "week" | "month" | "year";
export type SearchMode = "fast" | "deep";

export const PERIODS: { id: Period; label: string }[] = [
  { id: "all", label: "Tout" },
  { id: "week", label: "Cette semaine" },
  { id: "month", label: "Ce mois" },
  { id: "year", label: "Cette année" },
];

export interface Turn {
  id: string;
  question: string;
  answer: string;
  sources: Source[];
  status: "waking" | "searching" | "streaming" | "done" | "error" | "stopped";
  error?: string;
}

const DAYS: Record<Exclude<Period, "all">, number> = { week: 7, month: 30, year: 365 };

/** Date ISO (AAAA-MM-JJ) de début de période, ou undefined pour « Tout ». */
export function sinceFor(period: Period, now: Date = new Date()): string | undefined {
  if (period === "all") return undefined;
  const d = new Date(now.getTime() - DAYS[period] * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export const HISTORY_TURNS = 6;

/** Historique envoyé au backend : les 6 derniers tours aboutis. */
export function historyFor(turns: Turn[]): ChatMessage[] {
  return turns
    .filter((t) => (t.status === "done" || t.status === "stopped") && t.answer.trim())
    .slice(-HISTORY_TURNS)
    .flatMap((t) => [
      { role: "user" as const, content: t.question },
      { role: "assistant" as const, content: t.answer.slice(0, 8000) },
    ]);
}

export const SUGGESTIONS = [
  "Pourquoi InfoNCE a-t-il besoin de beaucoup d'exemples négatifs ?",
  "Quelles sont les nouveautés de la semaine sur les agents LLM ?",
  "Compare LoRA et le fine-tuning complet : coût, qualité, limites.",
  "Comment Mamba se passe-t-il de l'attention, et à quel prix ?",
  "Qu'est-ce que JEPA et en quoi diffère-t-il du masked autoencoding ?",
  "Quelles techniques réduisent les hallucinations des modèles de langage ?",
];
