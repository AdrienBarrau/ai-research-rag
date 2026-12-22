"use client";

import { ArrowUp, Plus, Sparkles, Square } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { streamSSE } from "@/lib/api";
import { SUGGESTIONS, historyFor, sinceFor, type Period, type SearchMode, type Turn } from "@/lib/research";
import { Filters, type DomainOption } from "./Filters";
import { Message } from "./Message";
import { SourcesPanel } from "./SourcesPanel";

const MIN_CHARS = 3;

export function Chat({ domains }: { domains: DomainOption[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [period, setPeriod] = useState<Period>("all");
  const [domain, setDomain] = useState("");
  const [mode, setMode] = useState<SearchMode>("deep");
  const [wakingAttempt, setWakingAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [clickedCite, setClickedCite] = useState<number | null>(null);
  const [hoverCite, setHoverCite] = useState<number | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  const turnsRef = useRef<Turn[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const turnEls = useRef(new Map<string, HTMLElement>());
  const lastAutoQ = useRef<string | null>(null);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  const busy = turns.some((t) => ["waking", "searching", "streaming"].includes(t.status));
  const selectedTurn = turns.find((t) => t.id === selected) ?? turns.at(-1);
  const activeCite = hoverCite ?? clickedCite;

  const update = useCallback((id: string, fn: (t: Turn) => Turn) => {
    setTurns((ts) => ts.map((t) => (t.id === id ? fn(t) : t)));
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (question.length < MIN_CHARS || abortRef.current) return;
      const id = crypto.randomUUID();
      const history = historyFor(turnsRef.current);
      setTurns((ts) => [...ts, { id, question, answer: "", sources: [], status: "searching" }]);
      setSelected(id);
      setClickedCite(null);
      setInput("");
      requestAnimationFrame(() =>
        turnEls.current.get(id)?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      await streamSSE(
        "/search/stream",
        { question, mode, history, since: sinceFor(period), domains: domain ? [domain] : null },
        (e) =>
          update(id, (t) => {
            switch (e.type) {
              case "sources":
                return { ...t, sources: e.items, status: "streaming" };
              case "token":
                return { ...t, answer: t.answer + e.text, status: "streaming" };
              case "error":
                return { ...t, status: "error", error: e.message };
              case "done":
                return t.status === "error" ? t : { ...t, status: "done" };
            }
          }),
        {
          signal: ctrl.signal,
          onWaking: (attempt) => {
            setWakingAttempt(attempt);
            update(id, (t) => ({ ...t, status: "waking" }));
          },
          onOpen: () => update(id, (t) => (t.status === "waking" ? { ...t, status: "searching" } : t)),
        },
      );
      if (ctrl.signal.aborted) update(id, (t) => ({ ...t, status: "stopped" }));
      abortRef.current = null;
    },
    [mode, period, domain, update],
  );

  // ?q= : pré-remplit et lance (liens « Interroger » / papiers fondateurs).
  const params = useSearchParams();
  const q = params.get("q");
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);
  useEffect(() => {
    if (q && q !== lastAutoQ.current) {
      lastAutoQ.current = q;
      void sendRef.current(q);
    }
  }, [q]);

  // Pas d'annulation au démontage : avec <Activity>, la page masquée termine sa réponse
  // et la retrouve au retour (et le double montage du mode strict ne coupe plus ?q=).

  // Hauteur automatique du champ de saisie.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  const stop = () => abortRef.current?.abort();

  const reset = () => {
    stop();
    setTurns([]);
    setSelected(null);
    setClickedCite(null);
    textareaRef.current?.focus();
  };

  const onCite = (turnId: string, n: number) => {
    setSelected(turnId);
    setClickedCite(n);
    setFocusTick((t) => t + 1);
  };

  const onCiteHover = (turnId: string, n: number | null) => {
    if (n !== null) setSelected(turnId);
    setHoverCite(n);
  };

  const empty = turns.length === 0;

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-h-[calc(100dvh-60px)] min-w-0 flex-col">
        <div className="sticky top-15 z-20 -mx-4 bg-paper/90 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
          <Filters
            period={period}
            onPeriod={setPeriod}
            domain={domain}
            onDomain={setDomain}
            mode={mode}
            onMode={setMode}
            domains={domains}
          />
        </div>

        <div className="flex-1 py-6">
          {empty ? (
            <div className="animate-rise mx-auto max-w-2xl pt-8 sm:pt-14">
              <p className="flex items-center gap-2 text-sm font-semibold text-accent">
                <Sparkles className="size-4" /> Assistant de recherche
              </p>
              <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
                Que veux-tu savoir ?
              </h1>
              <p className="mt-4 leading-relaxed text-muted">
                Les réponses s&apos;appuient sur les papiers fondateurs les plus cités et sur l&apos;actualité
                quotidienne d&apos;arXiv, la plupart lus en texte intégral. Chaque affirmation renvoie à son passage source.
              </p>
              <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="rounded-2xl border border-line bg-surface px-4 py-3 text-left text-sm leading-snug transition hover:-translate-y-0.5 hover:border-accent/50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-12">
              {turns.map((t) => (
                <div
                  key={t.id}
                  ref={(el) => {
                    if (el) turnEls.current.set(t.id, el);
                    else turnEls.current.delete(t.id);
                  }}
                  className="scroll-mt-32"
                >
                  <Message
                    turn={t}
                    wakingAttempt={wakingAttempt}
                    selected={selectedTurn?.id === t.id}
                    activeCite={activeCite}
                    onCite={onCite}
                    onCiteHover={onCiteHover}
                    onSelect={setSelected}
                    onRetry={(question) => void send(question)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          className="sticky bottom-0 -mx-4 bg-gradient-to-t from-paper via-paper to-transparent px-4 pb-5 pt-6 sm:-mx-6 sm:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <div
            className={`flex items-end gap-2 rounded-3xl border border-line bg-surface p-2 shadow-card focus-within:border-accent/60 ${
              empty ? "pl-5" : ""
            }`}
          >
            {!empty && (
              <button
                type="button"
                onClick={reset}
                title="Nouvelle conversation"
                aria-label="Nouvelle conversation"
                className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-sunken hover:text-ink"
              >
                <Plus className="size-[18px]" />
              </button>
            )}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              maxLength={2000}
              placeholder={empty ? "Pose une question sur la recherche en IA…" : "Une autre question, une précision…"}
              aria-label="Question"
              className="max-h-[180px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed outline-none placeholder:text-muted/70"
            />
            {busy ? (
              <button
                type="button"
                onClick={stop}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition hover:opacity-85"
                aria-label="Arrêter la réponse"
                title="Arrêter"
              >
                <Square className="size-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={input.trim().length < MIN_CHARS}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-ink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
                aria-label="Envoyer"
              >
                <ArrowUp className="size-[18px]" />
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">
            Entrée pour envoyer · Maj+Entrée pour aller à la ligne · Vérifie les points importants dans les sources.
          </p>
        </form>
      </div>

      <div className="hidden lg:block">
        <div className="sticky top-15 h-[calc(100dvh-60px)] py-4">
          <SourcesPanel
            sources={selectedTurn?.sources ?? []}
            active={activeCite}
            focusTick={focusTick}
            onHover={setHoverCite}
            loading={selectedTurn?.status === "searching"}
          />
        </div>
      </div>
    </div>
  );
}
