// Citations [n] dans les réponses : liens cliquables, hors code et maths.

const PROTECTED = /(```[\s\S]*?(?:```|$)|`[^`\n]*`|\$\$[\s\S]*?(?:\$\$|$)|\$[^$\n]+\$)/g;
// [1], [1, 2], [1;2] non suivis de "(" (sinon c'est déjà un lien Markdown).
const CITE = /\[(\d{1,3}(?:\s*[,;]\s*\d{1,3})*)\](?!\()/g;

function mapUnprotected(md: string, fn: (text: string) => string): string {
  return md
    .split(PROTECTED)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join("");
}

/** Remplace `[n]` par `[n](#cite-n)` ; `max` limite aux sources existantes. */
export function linkCitations(md: string, max?: number): string {
  return mapUnprotected(md, (text) =>
    text.replace(CITE, (whole, group: string) => {
      const nums = group.split(/\s*[,;]\s*/).map(Number);
      if (nums.some((n) => n < 1 || (max !== undefined && n > max))) return whole;
      return nums.map((n) => `[${n}](#cite-${n})`).join("");
    }),
  );
}

/** Numéros cités dans le texte, sans doublon, dans l'ordre d'apparition. */
export function citedNumbers(md: string): number[] {
  const seen = new Set<number>();
  mapUnprotected(md, (text) => {
    for (const m of text.matchAll(CITE)) for (const n of m[1].split(/\s*[,;]\s*/)) seen.add(Number(n));
    return text;
  });
  return [...seen];
}
