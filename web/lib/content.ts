// Lecture statique du contenu pédagogique (../content) — au build, côté serveur.
// Lectures synchrones : Next les inclut dans le rendu statique (cacheComponents).
import "server-only";

import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import type { Domain, NotionContent, NotionRef, NotionSummary } from "./types";

const CONTENT_DIR = process.env.CONTENT_DIR ?? path.join(process.cwd(), "..", "content");
const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/;

let curriculum: Domain[] | null = null;

export function getCurriculum(): Domain[] {
  if (!curriculum) {
    const raw = fs.readFileSync(path.join(CONTENT_DIR, "curriculum.yaml"), "utf-8");
    curriculum = (parse(raw) as { domains: Domain[] }).domains.map((d) => ({
      ...d,
      notions: d.notions.map((n) => ({ ...n, prerequisites: n.prerequisites ?? [], key_papers: n.key_papers ?? [] })),
    }));
  }
  return curriculum;
}

export function getDomain(id: string): Domain | null {
  return getCurriculum().find((d) => d.id === id) ?? null;
}

export function notionMeta(id: string): { domain: Domain; notion: NotionRef } | null {
  for (const domain of getCurriculum()) {
    const notion = domain.notions.find((n) => n.id === id);
    if (notion) return { domain, notion };
  }
  return null;
}

export function getNotion(id: string): NotionContent | null {
  if (!SAFE_ID.test(id)) return null;
  const file = path.join(CONTENT_DIR, "notions", `${id}.json`);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf-8")) as NotionContent;
}

/** Ids des notions qui ont un contenu JSON (rédigé ou généré). */
export function availableNotionIds(): Set<string> {
  const dir = path.join(CONTENT_DIR, "notions");
  if (!fs.existsSync(dir)) return new Set();
  return new Set(
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5)),
  );
}

/** Toutes les notions disponibles, pour la révision (flashcards). */
export function getAllNotions(): NotionContent[] {
  return [...availableNotionIds()].sort().flatMap((id) => {
    const n = getNotion(id);
    return n ? [n] : [];
  });
}

export function notionSummaries(domain: Domain): NotionSummary[] {
  return domain.notions.map((ref) => {
    const n = getNotion(ref.id);
    return {
      id: ref.id,
      title: ref.title,
      summary: ref.summary,
      prerequisites: ref.prerequisites,
      key_papers: ref.key_papers,
      available: n !== null,
      status: n?.status ?? null,
      level: n?.level ?? null,
      minutes: n?.minutes ?? null,
      cards: n?.flashcards.length ?? 0,
    };
  });
}
