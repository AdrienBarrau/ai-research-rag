"use client";

import { BookOpen, GraduationCap, Layers, ListChecks, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { markRead, mastery, updateProgress } from "@/lib/progress";
import type { NotionContent } from "@/lib/types";
import { useProgress } from "@/lib/useProgress";
import { Flashcards } from "./Flashcards";
import { MasteryRing } from "./MasteryRing";
import { OpenQuestion } from "./OpenQuestion";
import { Quiz } from "./Quiz";
import { Sheet, type NotionLink } from "./Sheet";
import { Tutor } from "./Tutor";

type Tab = "sheet" | "cards" | "quiz" | "open";

export function NotionView({ notion, links }: { notion: NotionContent; links: Record<string, NotionLink> }) {
  const [tab, setTab] = useState<Tab>("sheet");
  const [tutorOpen, setTutorOpen] = useState(false);
  const { progress, ready } = useProgress();
  const m = ready ? mastery(progress, notion.id, notion.flashcards.length) : 0;

  useEffect(() => {
    updateProgress((p) => markRead(p, notion.id));
  }, [notion.id]);

  const tabs: { id: Tab; label: string; icon: typeof BookOpen }[] = [
    { id: "sheet", label: "Fiche", icon: BookOpen },
    { id: "cards", label: `Flashcards · ${notion.flashcards.length}`, icon: Layers },
    { id: "quiz", label: "Quiz", icon: ListChecks },
    { id: "open", label: "Questions ouvertes", icon: PenLine },
  ];

  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <div className="sticky top-15 z-20 -mx-4 mt-8 border-b border-line bg-paper/90 px-4 backdrop-blur-md sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-1 overflow-x-auto py-2" role="tablist">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => go(id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                tab === id ? "bg-ink text-paper" : "text-muted hover:bg-sunken hover:text-ink"
              }`}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
          <span className="ml-auto flex shrink-0 items-center gap-3 pl-3">
            <span className="hidden items-center gap-2 text-xs text-muted sm:flex">
              <MasteryRing value={m} size={30} stroke={3} label={false} />
              <span className="tabular-nums">{Math.round(m * 100)} %</span>
            </span>
            <button
              type="button"
              onClick={() => setTutorOpen(true)}
              className="hidden items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-sm font-semibold text-accent-ink transition hover:opacity-90 sm:flex"
            >
              <GraduationCap className="size-4" /> Tuteur
            </button>
          </span>
        </div>
      </div>

      <div className="py-10" role="tabpanel">
        {tab === "sheet" && (
          <>
            <Sheet sheet={notion.sheet} links={links} />
            <div className="mt-14 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-line bg-surface p-6">
              <div>
                <p className="font-serif text-lg font-semibold">Prêt à vérifier ?</p>
                <p className="text-sm text-muted">5 questions, une explication pour chacune.</p>
              </div>
              <button
                type="button"
                onClick={() => go("quiz")}
                className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition hover:opacity-85"
              >
                Lancer le quiz
              </button>
            </div>
          </>
        )}
        {tab === "cards" && <Flashcards notionId={notion.id} cards={notion.flashcards} />}
        {tab === "quiz" && <Quiz notionId={notion.id} questions={notion.quiz} cardCount={notion.flashcards.length} />}
        {tab === "open" && (
          <div className="space-y-6">
            {notion.open_questions.map((q, i) => (
              <OpenQuestion key={i} notionId={notion.id} index={i} question={q} />
            ))}
          </div>
        )}
      </div>

      {!tutorOpen && (
        <button
          type="button"
          onClick={() => setTutorOpen(true)}
          className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-semibold text-accent-ink shadow-card sm:hidden"
        >
          <GraduationCap className="size-4" /> Tuteur
        </button>
      )}
      <Tutor notionId={notion.id} title={notion.title} open={tutorOpen} onClose={() => setTutorOpen(false)} />
    </>
  );
}
