import { describe, expect, it } from "vitest";
import { normalizeMath } from "./markdown";

describe("normalizeMath", () => {
  it("isole en bloc un $$…$$ seul sur sa ligne au milieu d'un paragraphe", () => {
    const md = "Avec un score :\n$$\\mathcal{L} = -\\log x$$\nLa borne…";
    expect(normalizeMath(md)).toBe("Avec un score :\n\n$$\n\\mathcal{L} = -\\log x\n$$\n\nLa borne…");
  });

  it("laisse un $$…$$ au milieu d'une phrase en ligne", () => {
    const md = "on a $$a+b$$ ici";
    expect(normalizeMath(md)).toBe(md);
  });

  it("convertit \\( \\) et \\[ \\] des LLM", () => {
    expect(normalizeMath("soit \\(x^2\\) et\n\\[y = 1\\]\nfin")).toBe("soit $x^2$ et\n\n$$\ny = 1\n$$\n\nfin");
  });

  it("ne touche pas aux blocs de code", () => {
    const md = "```\n$$x$$\n```";
    expect(normalizeMath(md)).toBe(md);
  });
});
