import { describe, expect, it } from "vitest";
import {
  PROGRESS_KEY,
  countDue,
  emptyProgress,
  exportProgress,
  importProgress,
  loadProgress,
  mastery,
  recordOpen,
  recordQuiz,
  saveProgress,
  type StorageLike,
} from "./progress";

function memoryStorage(init: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe("loadProgress", () => {
  it("renvoie une progression vide quand rien n'est stocké", () => {
    expect(loadProgress(memoryStorage())).toEqual(emptyProgress());
  });

  it("réinitialise proprement un JSON corrompu en gardant une copie", () => {
    const s = memoryStorage({ [PROGRESS_KEY]: "{oops" });
    expect(loadProgress(s)).toEqual(emptyProgress());
    expect(s.data.get(`${PROGRESS_KEY}:backup`)).toBe("{oops");
  });

  it("réinitialise une progression d'une autre version", () => {
    const s = memoryStorage({ [PROGRESS_KEY]: JSON.stringify({ version: 0, foo: 1 }) });
    expect(loadProgress(s)).toEqual(emptyProgress());
  });

  it("réinitialise une structure invalide (champs du mauvais type)", () => {
    const s = memoryStorage({ [PROGRESS_KEY]: JSON.stringify({ version: 1, notions: [], cards: "x", log: {} }) });
    expect(loadProgress(s)).toEqual(emptyProgress());
  });

  it("écarte une à une les cartes abîmées et garde les autres", () => {
    const good = {
      due: "2026-12-01T00:00:00.000Z",
      stability: 2,
      difficulty: 5,
      scheduled_days: 1,
      learning_steps: 0,
      reps: 1,
      lapses: 0,
      state: 2,
      last_review: "2026-11-30T00:00:00.000Z",
    };
    const stored = {
      version: 1,
      notions: {},
      cards: {
        "a#0": good,
        "x#0": { due: "2026-12-01T00:00:00.000Z" },
        "y#0": { ...good, state: 7 },
        "z#0": { ...good, stability: "2" },
        "w#0": { ...good, last_review: "hier" },
      },
      log: [],
    };
    const s = memoryStorage({ [PROGRESS_KEY]: JSON.stringify(stored) });
    expect(Object.keys(loadProgress(s).cards)).toEqual(["a#0"]);
    expect(Object.keys(importProgress(JSON.stringify(stored)).cards)).toEqual(["a#0"]);
  });

  it("ne plante pas si le stockage est indisponible", () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {},
    };
    expect(loadProgress(broken)).toEqual(emptyProgress());
    expect(() => saveProgress(emptyProgress(), broken)).not.toThrow();
  });

  it("relit ce qui a été sauvegardé", () => {
    const s = memoryStorage();
    const p = emptyProgress();
    p.notions["react"] = { quizBest: 4, openScores: [3, null] };
    saveProgress(p, s);
    expect(loadProgress(s)).toEqual(p);
  });
});

describe("export / import", () => {
  it("fait l'aller-retour", () => {
    const p = emptyProgress();
    p.notions["jepa"] = { quizBest: 5, openScores: [4, 2] };
    expect(importProgress(exportProgress(p))).toEqual(p);
  });

  it("refuse un fichier invalide avec un message clair", () => {
    expect(() => importProgress('{"version":2}')).toThrow(/progression/i);
    expect(() => importProgress("pas du json")).toThrow(/progression/i);
  });
});

describe("countDue", () => {
  it("compte les cartes dont l'échéance est passée", () => {
    const p = emptyProgress();
    const now = new Date("2026-12-22T10:00:00Z");
    const card = { stability: 0, difficulty: 0, scheduled_days: 0, learning_steps: 0, reps: 0, lapses: 0, state: 0 };
    p.cards["react#0"] = { ...card, due: "2026-12-21T10:00:00Z" };
    p.cards["react#1"] = { ...card, due: "2026-12-22T09:59:00Z" };
    p.cards["react#2"] = { ...card, due: "2026-12-25T10:00:00Z" };
    expect(countDue(p, now)).toBe(2);
  });
});

describe("mastery", () => {
  it("vaut 0 sans activité et 1 quand tout est maîtrisé", () => {
    const p = emptyProgress();
    expect(mastery(p, "react")).toBe(0);
    p.notions["react"] = { quizBest: 5, openScores: [4, 4] };
    p.cards["react#0"] = {
      due: "2027-02-01T00:00:00Z",
      stability: 40,
      difficulty: 5,
      scheduled_days: 30,
      learning_steps: 0,
      reps: 4,
      lapses: 0,
      state: 2,
    };
    expect(mastery(p, "react")).toBeCloseTo(1);
  });

  it("monte avec un quiz partiellement réussi", () => {
    const p = emptyProgress();
    p.notions["react"] = { quizBest: 3 };
    const m = mastery(p, "react");
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThan(0.5);
  });
});

describe("recordQuiz / recordOpen", () => {
  it("garde le meilleur score au QCM et journalise chaque tentative", () => {
    const p = emptyProgress();
    recordQuiz(p, "react", 3);
    recordQuiz(p, "react", 2);
    expect(p.notions["react"].quizBest).toBe(3);
    expect(p.log.map((l) => [l.kind, l.value])).toEqual([
      ["quiz", 3],
      ["quiz", 2],
    ]);
  });

  it("garde la meilleure note par question ouverte", () => {
    const p = emptyProgress();
    recordOpen(p, "react", 1, 2);
    recordOpen(p, "react", 1, 4);
    recordOpen(p, "react", 1, 1);
    expect(p.notions["react"].openScores).toEqual([null, 4]);
  });
});
