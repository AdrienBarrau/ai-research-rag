import { describe, expect, it } from "vitest";
import { emptyProgress } from "./progress";
import { addNotionCards, cardId, hasNotionCards } from "./review";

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
