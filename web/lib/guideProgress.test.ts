import { describe, expect, it } from "vitest";
import { completion, emptyGuideProgress, loadGuideProgress, toggleStep } from "./guideProgress";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => {
      data[k] = v;
    },
    removeItem: (k: string) => {
      delete data[k];
    },
  };
}

describe("progression des guides", () => {
  it("coche puis décoche une étape", () => {
    let p = toggleStep(emptyGuideProgress(), "ollama", 2);
    expect(p.done.ollama).toEqual([2]);
    p = toggleStep(p, "ollama", 0);
    expect(p.done.ollama).toEqual([0, 2]);
    p = toggleStep(p, "ollama", 2);
    expect(p.done.ollama).toEqual([0]);
  });

  it("ne modifie pas l'état d'origine", () => {
    const base = emptyGuideProgress();
    toggleStep(base, "x", 1);
    expect(base.done).toEqual({});
  });

  it("calcule la part d'étapes faites, en ignorant les index hors limites", () => {
    const p = { version: 1 as const, done: { g: [0, 1, 9] } };
    expect(completion(p, "g", 4)).toBe(0.5);
    expect(completion(p, "autre", 4)).toBe(0);
    expect(completion(p, "g", 0)).toBe(0);
  });

  it("repart à zéro si le stockage est illisible ou d'une autre version", () => {
    expect(loadGuideProgress(memoryStorage({ "ai-rag:guides": "{oops" }))).toEqual(emptyGuideProgress());
    expect(loadGuideProgress(memoryStorage({ "ai-rag:guides": '{"version":2,"done":{}}' }))).toEqual(
      emptyGuideProgress(),
    );
    const ok = '{"version":1,"done":{"g":[1,"x",3]}}';
    expect(loadGuideProgress(memoryStorage({ "ai-rag:guides": ok })).done.g).toEqual([1, 3]);
  });
});
