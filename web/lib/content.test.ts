import { describe, expect, it } from "vitest";
import { getCurriculum, getDomain, getNotion, notionMeta, notionSummaries } from "./content";

describe("content (lecture statique de ../content)", () => {
  it("charge les 15 domaines du curriculum", () => {
    const domains = getCurriculum();
    expect(domains).toHaveLength(15);
    expect(domains.map((d) => d.id)).toContain("self-supervised");
    expect(getDomain("agents")?.notions.map((n) => n.id)).toContain("react");
  });

  it("renvoie le contenu d'une notion rédigée", () => {
    const n = getNotion("contrastive-infonce");
    expect(n?.status).toBe("reviewed");
    expect(n?.quiz).toHaveLength(5);
    expect(n?.sheet.papers.length).toBeGreaterThan(0);
  });

  it("renvoie null pour une notion sans contenu ou un id dangereux", () => {
    expect(getNotion("backprop")).toBeNull();
    expect(getNotion("../curriculum")).toBeNull();
    expect(getNotion("inconnue")).toBeNull();
  });

  it("retrouve le domaine et la fiche de curriculum d'une notion", () => {
    const meta = notionMeta("jepa");
    expect(meta?.domain.id).toBe("self-supervised");
    expect(meta?.notion.title).toBeTruthy();
  });
});

describe("notionSummaries", () => {
  it("marque les notions disponibles avec leur nombre de flashcards", () => {
    const domain = getDomain("self-supervised")!;
    const sums = notionSummaries(domain);
    expect(sums).toHaveLength(domain.notions.length);
    expect(sums.every((s) => s.available && s.status === "reviewed" && s.cards >= 8)).toBe(true);
    const dl = notionSummaries(getDomain("deep-learning")!);
    expect(dl.find((s) => s.id === "backprop")).toMatchObject({ available: false, status: null, cards: 0 });
  });
});
