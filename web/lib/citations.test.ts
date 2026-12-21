import { describe, expect, it } from "vitest";
import { citedNumbers, linkCitations } from "./citations";

describe("linkCitations", () => {
  it("transforme [n] en lien de citation", () => {
    expect(linkCitations("InfoNCE [1] maximise une borne [2].")).toBe(
      "InfoNCE [1](#cite-1) maximise une borne [2](#cite-2).",
    );
  });

  it("gère les groupes [1, 3] et [1][2]", () => {
    expect(linkCitations("vu dans [1, 3] et [2][4]")).toBe(
      "vu dans [1](#cite-1)[3](#cite-3) et [2](#cite-2)[4](#cite-4)",
    );
  });

  it("ne touche ni au code, ni aux maths, ni aux liens existants", () => {
    const md = "`x[1]` et $a_{[2]}$ et [voir](https://a.b) et [3](https://x)\n```\ny[4]\n```";
    expect(linkCitations(md)).toBe(md);
  });

  it("ne transforme pas un nombre hors des sources disponibles", () => {
    expect(linkCitations("cf. [1] et [9]", 3)).toBe("cf. [1](#cite-1) et [9]");
  });
});

describe("citedNumbers", () => {
  it("liste les numéros cités, sans doublon, dans l'ordre", () => {
    expect(citedNumbers("a [2] b [1, 2] c [3]")).toEqual([2, 1, 3]);
  });
});
