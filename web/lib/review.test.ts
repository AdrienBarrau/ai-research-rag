import { describe, expect, it } from "vitest";
import { emptyProgress } from "./progress";
import { addNotionCards, cardId, dueCards, formatInterval, hasNotionCards, previewDue, rateCard } from "./review";

describe("addNotionCards", () => {
  const now = new Date("2026-12-22T10:00:00Z");

  it("ajoute une carte FSRS neuve, due tout de suite, par flashcard", () => {
    const p = emptyProgress();
    const added = addNotionCards(p, "react", 3, now);
    expect(added).toBe(3);
    expect(Object.keys(p.cards)).toEqual(["react#0", "react#1", "react#2"]);
    expect(Date.parse(p.cards["react#0"].due)).toBeLessThanOrEqual(now.getTime());
    expect(p.cards["react#0"].reps).toBe(0);
  });

  it("est idempotent : ne réinitialise pas une carte déjà apprise", () => {
    const p = emptyProgress();
    addNotionCards(p, "react", 2, now);
    p.cards["react#0"] = { ...p.cards["react#0"], reps: 3, stability: 12 };
    expect(addNotionCards(p, "react", 2, now)).toBe(0);
    expect(p.cards["react#0"].reps).toBe(3);
  });

  it("indique si les cartes d'une notion sont déjà dans le paquet", () => {
    const p = emptyProgress();
    expect(hasNotionCards(p, "react")).toBe(false);
    addNotionCards(p, "react", 1, now);
    expect(hasNotionCards(p, "react")).toBe(true);
    expect(cardId("react", 4)).toBe("react#4");
  });
});

describe("dueCards / rateCard", () => {
  const now = new Date("2026-12-22T10:00:00Z");

  it("une carte neuve est due immédiatement, triée par échéance", () => {
    const p = emptyProgress();
    addNotionCards(p, "jepa", 2, new Date("2026-12-21T10:00:00Z"));
    addNotionCards(p, "react", 1, new Date("2026-12-20T10:00:00Z"));
    expect(dueCards(p, now)).toEqual([
      { cardId: "react#0", notionId: "react", index: 0 },
      { cardId: "jepa#0", notionId: "jepa", index: 0 },
      { cardId: "jepa#1", notionId: "jepa", index: 1 },
    ]);
  });

  it("après « Bien », la carte n'est plus due maintenant", () => {
    const p = emptyProgress();
    addNotionCards(p, "react", 1, now);
    rateCard(p, "react#0", 3, now);
    expect(dueCards(p, now)).toEqual([]);
    expect(p.cards["react#0"].reps).toBe(1);
    expect(p.log.at(-1)).toMatchObject({ kind: "review", notion: "react", value: 3 });
  });

  it("« Encore » la rend due dans moins d'un jour", () => {
    const p = emptyProgress();
    addNotionCards(p, "react", 1, now);
    rateCard(p, "react#0", 1, now);
    const due = Date.parse(p.cards["react#0"].due);
    expect(due - now.getTime()).toBeLessThan(86_400_000);
    expect(dueCards(p, new Date(now.getTime() + 86_400_000))).toHaveLength(1);
  });

  it("« Facile » espace davantage que « Bien »", () => {
    const a = emptyProgress();
    const b = emptyProgress();
    addNotionCards(a, "x", 1, now);
    addNotionCards(b, "x", 1, now);
    rateCard(a, "x#0", 3, now);
    rateCard(b, "x#0", 4, now);
    expect(Date.parse(b.cards["x#0"].due)).toBeGreaterThan(Date.parse(a.cards["x#0"].due));
  });

  it("ignore une carte inconnue", () => {
    const p = emptyProgress();
    expect(() => rateCard(p, "nope#0", 3, now)).not.toThrow();
    expect(p.cards).toEqual({});
  });
});

describe("previewDue / formatInterval", () => {
  const now = new Date("2026-12-22T10:00:00Z");
  it("donne l'échéance de chaque note, croissante de Encore à Facile", () => {
    const p = emptyProgress();
    addNotionCards(p, "react", 1, now);
    const prev = previewDue(p, "react#0", now)!;
    expect(prev[1].getTime()).toBeLessThan(prev[3].getTime());
    expect(prev[3].getTime()).toBeLessThan(prev[4].getTime());
  });

  it("formate un intervalle lisiblement", () => {
    expect(formatInterval(now, new Date(now.getTime() + 5 * 60_000))).toBe("5 min");
    expect(formatInterval(now, new Date(now.getTime() + 3 * 3_600_000))).toBe("3 h");
    expect(formatInterval(now, new Date(now.getTime() + 4 * 86_400_000))).toBe("4 j");
    expect(formatInterval(now, new Date(now.getTime() + 60 * 86_400_000))).toBe("2 mois");
  });
});
