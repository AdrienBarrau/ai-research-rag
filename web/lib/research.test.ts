import { describe, expect, it } from "vitest";
import { historyFor, sinceFor, type Turn } from "./research";

describe("sinceFor", () => {
  const now = new Date("2026-12-22T15:00:00Z");
  it("calcule la date de début de chaque période", () => {
    expect(sinceFor("all", now)).toBeUndefined();
    expect(sinceFor("week", now)).toBe("2026-12-15");
    expect(sinceFor("month", now)).toBe("2026-11-22");
    expect(sinceFor("year", now)).toBe("2025-12-22");
  });
});

describe("historyFor", () => {
  it("garde les 6 derniers tours complets, sans les réponses en erreur ou vides", () => {
    const turns: Turn[] = Array.from({ length: 8 }, (_, i) => ({
      id: String(i),
      question: `q${i}`,
      answer: i === 6 ? "" : `a${i}`,
      sources: [],
      status: i === 6 ? "error" : "done",
    }));
    const h = historyFor(turns);
    expect(h).toHaveLength(12); // tours valides 0–5 et 7 → les 6 derniers : 1–5 et 7
    expect(h[0]).toEqual({ role: "user", content: "q1" });
    expect(h.at(-1)).toEqual({ role: "assistant", content: "a7" });
    expect(h.some((m) => m.content === "q6")).toBe(false);
  });
});
