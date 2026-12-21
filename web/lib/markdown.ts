// Préparation du Markdown (LLM et fiches) avant react-markdown + remark-math.

const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g;

/**
 * - \( \) et \[ \] (fréquents chez les LLM) → $ et $$ ;
 * - un $$…$$ seul sur sa ligne, collé à un paragraphe, devient un vrai bloc
 *   (remark-math le traiterait sinon comme des maths en ligne).
 */
export function normalizeMath(md: string): string {
  return md
    .split(CODE)
    .map((part, i) => {
      if (i % 2 === 1) return part;
      return part
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => `$$${m}$$`)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_, m: string) => `$${m}$`)
        .replace(
          /(^|\n)[ \t]*\$\$([\s\S]+?)\$\$[ \t]*(?=\n|$)/g,
          (_, pre: string, m: string) => `${pre}\n$$\n${m.trim()}\n$$\n`,
        )
        .replace(/\n{3,}/g, "\n\n");
    })
    .join("");
}
