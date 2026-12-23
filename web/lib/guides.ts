// Guides pratiques (../content/guides) : lecture statique au build, côté serveur.
import "server-only";

import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import type { Guide, Track } from "./types";

const CONTENT_DIR = process.env.CONTENT_DIR ?? path.join(process.cwd(), "..", "content");
const GUIDES_DIR = path.join(CONTENT_DIR, "guides");
const SAFE_ID = /^[a-z0-9][a-z0-9-]*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

let tracks: Track[] | null = null;

export function getTracks(): Track[] {
  if (!tracks) {
    const raw = fs.readFileSync(path.join(GUIDES_DIR, "tracks.yaml"), "utf-8");
    tracks = (parse(raw) as { tracks: Track[] }).tracks;
  }
  return tracks;
}

export function getTrack(id: string): Track | null {
  return getTracks().find((t) => t.id === id) ?? null;
}

export function getGuide(id: string): Guide | null {
  if (!SAFE_ID.test(id)) return null;
  const file = path.join(GUIDES_DIR, `${id}.yaml`);
  if (!fs.existsSync(file)) return null;
  return parse(fs.readFileSync(file, "utf-8")) as Guide;
}

export function trackGuides(track: Track): Guide[] {
  return track.guides.flatMap((id) => {
    const g = getGuide(id);
    return g ? [g] : [];
  });
}

export function guideNeighbors(track: Track, guideId: string): { prev: string | null; next: string | null } {
  const i = track.guides.indexOf(guideId);
  return { prev: i > 0 ? track.guides[i - 1] : null, next: i >= 0 ? (track.guides[i + 1] ?? null) : null };
}

/** Erreurs de structure d'un guide (vide = valide). */
export function validateGuide(g: Guide, knownNotions: Set<string>): string[] {
  const errs: string[] = [];
  const text = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  for (const k of ["id", "track", "title", "summary", "cost", "goal_md"] as const) {
    if (!text(g[k])) errs.push(`${k} manquant`);
  }
  if (!SAFE_ID.test(g.id ?? "")) errs.push(`id invalide : ${g.id}`);
  if (!["debutant", "intermediaire"].includes(g.level)) errs.push(`level invalide : ${g.level}`);
  if (!(Number.isInteger(g.minutes) && g.minutes > 0)) errs.push("minutes invalide");
  if (!ISO_DATE.test(g.verified ?? "")) errs.push("verified doit être une date AAAA-MM-JJ");
  if (!Array.isArray(g.needs) || g.needs.length === 0) errs.push("needs vide");
  if ((g.needs ?? []).some((n) => !text(n))) errs.push("needs : chaque élément doit être un texte");
  if (!Array.isArray(g.steps) || g.steps.length < 3) errs.push("au moins 3 étapes");
  for (const [i, s] of (g.steps ?? []).entries()) {
    if (!text(s.title) || !text(s.body_md)) errs.push(`étape ${i + 1} incomplète`);
    if (s.check !== undefined && !text(s.check)) errs.push(`étape ${i + 1} : check doit être un texte`);
  }
  for (const t of g.troubleshooting ?? []) {
    if (!text(t.problem) || !text(t.fix_md)) errs.push("dépannage incomplet (problem et fix_md doivent être des textes)");
  }
  if (!Array.isArray(g.takeaways) || g.takeaways.length < 2) errs.push("au moins 2 points à retenir");
  if ((g.takeaways ?? []).some((t) => !text(t))) errs.push("takeaways : chaque élément doit être un texte");
  for (const n of g.related_notions ?? []) {
    if (!knownNotions.has(n)) errs.push(`notion liée inconnue : ${n}`);
  }
  for (const l of g.links ?? []) {
    if (!text(l.label) || !/^https:\/\//.test(l.url)) errs.push(`lien invalide : ${l.url}`);
  }
  return errs;
}
