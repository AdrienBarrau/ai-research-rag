import { describe, expect, it } from "vitest";
import { getCurriculum } from "./content";
import { getGuide, getTrack, getTracks, guideNeighbors, trackGuides, validateGuide } from "./guides";
import type { Guide } from "./types";

const notionIds = new Set(getCurriculum().flatMap((d) => d.notions.map((n) => n.id)));

function sample(over: Partial<Guide> = {}): Guide {
  return {
    id: "exemple",
    track: "ia-au-quotidien",
    title: "Exemple",
    summary: "Un guide d'exemple.",
    level: "debutant",
    minutes: 20,
    cost: "0 €",
    verified: "2026-12-23",
    goal_md: "Faire une chose.",
    needs: ["Un PC"],
    steps: [
      { title: "Un", body_md: "Faire un.", check: "Ça marche si un." },
      { title: "Deux", body_md: "Faire deux." },
      { title: "Trois", body_md: "Faire trois." },
    ],
    troubleshooting: [{ problem: "Ça plante", fix_md: "Redémarrer." }],
    takeaways: ["Une idée", "Une autre"],
    related_notions: ["react"],
    links: [{ label: "Site", url: "https://example.com" }],
    ...over,
  };
}

describe("validateGuide", () => {
  it("accepte un guide complet", () => {
    expect(validateGuide(sample(), notionIds)).toEqual([]);
  });

  it("refuse une notion liée inconnue", () => {
    expect(validateGuide(sample({ related_notions: ["inconnue"] }), notionIds).join()).toMatch(/inconnue/);
  });

  it("exige au moins 3 étapes et une date de vérification ISO", () => {
    const errs = validateGuide(sample({ steps: [{ title: "a", body_md: "b" }], verified: "hier" }), notionIds);
    expect(errs.some((e) => /étapes/.test(e))).toBe(true);
    expect(errs.some((e) => /verified/.test(e))).toBe(true);
  });

  it("refuse un champ texte lu comme un objet (piège YAML « clé : valeur »)", () => {
    const piege = { "Contexte, tâche": "la recette" } as unknown as string;
    expect(validateGuide(sample({ takeaways: [piege, "ok"] }), notionIds).join()).toMatch(/takeaways/);
    expect(validateGuide(sample({ needs: [piege] }), notionIds).join()).toMatch(/needs/);
    const step = { title: "a", body_md: "b", check: piege };
    expect(validateGuide(sample({ steps: [step, step, step] }), notionIds).join()).toMatch(/check/);
    expect(validateGuide(sample({ summary: piege }), notionIds).join()).toMatch(/summary/);
  });

  it("refuse un lien non https", () => {
    expect(validateGuide(sample({ links: [{ label: "x", url: "http://x.org" }] }), notionIds)).not.toEqual([]);
  });
});

describe("contenu des guides (../content/guides)", () => {
  it("expose les deux parcours dans l'ordre", () => {
    expect(getTracks().map((t) => t.id)).toEqual(["ia-au-quotidien", "robotique"]);
    expect(getTrack("inconnu")).toBeNull();
  });

  it("chaque guide référencé existe, est valide et appartient à son parcours", () => {
    for (const track of getTracks()) {
      expect(track.guides.length).toBeGreaterThanOrEqual(5);
      for (const g of trackGuides(track)) {
        expect(g.track).toBe(track.id);
        expect(validateGuide(g, notionIds), g.id).toEqual([]);
      }
      expect(trackGuides(track).map((g) => g.id)).toEqual(track.guides);
      expect(track.budget).toBeTruthy();
    }
  });

  it("un guide n'est référencé que par un seul parcours", () => {
    const all = getTracks().flatMap((t) => t.guides);
    expect(new Set(all).size).toBe(all.length);
  });

  it("refuse un id dangereux", () => {
    expect(getGuide("../tracks")).toBeNull();
  });

  it("donne le guide précédent et suivant dans le parcours", () => {
    const track = getTracks()[1];
    const [first, second] = track.guides;
    expect(guideNeighbors(track, first)).toEqual({ prev: null, next: second });
    expect(guideNeighbors(track, second).prev).toBe(first);
  });
});
