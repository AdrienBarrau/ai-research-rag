// Miroirs TypeScript des modèles pydantic du backend (src/ai_rag/...).
// Garder les noms de champs strictement identiques.

/** curriculum.py — NotionRef */
export interface NotionRef {
  id: string;
  title: string;
  summary: string;
  prerequisites: string[];
  key_papers: string[];
}

/** curriculum.py — Domain */
export interface Domain {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  openalex_query: string;
  notions: NotionRef[];
}

/** learn/schema.py */
export interface ConnectionRef {
  id: string;
  why: string;
}

export interface PaperRef {
  arxiv_id: string;
  title: string;
  year: number;
  why: string;
}

export interface Sheet {
  intuition_md: string;
  formalism_md: string;
  example_md: string;
  pitfalls: string[];
  connections: ConnectionRef[];
  papers: PaperRef[];
}

export interface Flashcard {
  front_md: string;
  back_md: string;
}

export interface MCQ {
  question_md: string;
  choices: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation_md: string;
}

export interface OpenQuestion {
  question_md: string;
  rubric: string[];
  model_answer_md: string;
}

export type NotionStatus = "reviewed" | "draft";
export type NotionLevel = "intro" | "intermediaire" | "avance";

export interface NotionContent {
  id: string;
  domain: string;
  title: string;
  status: NotionStatus;
  level: NotionLevel;
  minutes: number;
  summary: string;
  sheet: Sheet;
  flashcards: Flashcard[];
  quiz: MCQ[];
  open_questions: OpenQuestion[];
}

/** rag/answer.py — source_dict */
export interface Source {
  n: number;
  arxiv_id: string;
  title: string;
  authors: string[];
  published: string;
  section: string;
  text: string;
  url: string;
  pdf_url: string;
  live: boolean;
  score: number;
  upvotes: number | null;
  citations: number | null;
}

/** Événements SSE de /search/stream et /learn/tutor/stream */
export type StreamEvent =
  | { type: "sources"; items: Source[] }
  | { type: "token"; text: string }
  | { type: "error"; message: string }
  | { type: "done" };

/** models.py — PaperMeta (+ url) renvoyé par /papers/recent */
export interface Paper {
  arxiv_id: string;
  title: string;
  authors: string[];
  abstract: string;
  published: string;
  categories: string[];
  citations: number | null;
  upvotes: number | null;
  domains: string[];
  source: "foundation" | "daily" | "notion" | "live";
  tldr_fr: string | null;
  url: string;
}

/** learn/grade.py — Grade */
export interface Grade {
  score: number;
  verdict_md: string;
  missing: string[];
}

/** /digest */
export interface Digest {
  week: string;
  generated: string;
  summary_md: string;
  papers: Omit<Paper, "url">[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Résumé sérialisable d'une notion pour les listes (curriculum + état du contenu). */
export interface NotionSummary {
  id: string;
  title: string;
  summary: string;
  prerequisites: string[];
  key_papers: string[];
  available: boolean;
  status: NotionStatus | null;
  level: NotionLevel | null;
  minutes: number | null;
  cards: number;
}
