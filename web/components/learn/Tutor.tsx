"use client";

import { AlertTriangle, ArrowUp, GraduationCap, Loader2, Square, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Markdown } from "@/components/Markdown";
import { WakingBanner } from "@/components/research/WakingBanner";
import { streamSSE } from "@/lib/api";
import type { ChatMessage, Source } from "@/lib/types";

interface TutorMessage extends ChatMessage {
  sources?: Source[];
  error?: string;
}

const STARTERS = [
  "Explique-moi cette notion autrement, plus simplement.",
  "Donne-moi un exemple concret, avec des chiffres.",
  "Pose-moi une question pour vérifier que j'ai compris.",
  "Quelle est l'erreur la plus fréquente sur ce sujet ?",
];

export function Tutor({ notionId, title, open, onClose }: { notionId: string; title: string; open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState("");
  const [socratic, setSocratic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patchLast = (fn: (m: TutorMessage) => TutorMessage) =>
    setMessages((ms) => [...ms.slice(0, -1), fn(ms[ms.length - 1])]);

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    const history: ChatMessage[] = [
      ...messages.filter((m) => !m.error && m.content).map(({ role, content }) => ({ role, content })),
      { role: "user" as const, content: text },
    ].slice(-30);
    setMessages((ms) => [...ms, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    await streamSSE(
      "/learn/tutor/stream",
      { notion_id: notionId, messages: history, socratic },
      (e) => {
        if (e.type === "sources") patchLast((m) => ({ ...m, sources: e.items }));
        else if (e.type === "token") patchLast((m) => ({ ...m, content: m.content + e.text }));
        else if (e.type === "error") patchLast((m) => ({ ...m, error: e.message }));
      },
      { signal: ctrl.signal, onWaking: setWaking, onOpen: () => setWaking(0) },
    );
    setWaking(0);
    setBusy(false);
    abortRef.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  };

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px] transition lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-line bg-paper shadow-2xl transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        aria-label="Tuteur"
        aria-hidden={!open}
        inert={!open}
      >
        <header className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="grid size-9 place-items-center rounded-xl bg-accent-soft text-accent">
            <GraduationCap className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-serif font-semibold">Tuteur</p>
            <p className="truncate text-xs text-muted">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
            aria-label="Fermer le tuteur"
          >
            <X className="size-4" />
          </button>
        </header>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-line px-5 py-3 text-sm">
          <span>
            <span className="font-medium">Mode socratique</span>
            <span className="block text-xs text-muted">Le tuteur te guide par des questions au lieu de donner la réponse.</span>
          </span>
          <span className="relative inline-flex">
            <input type="checkbox" className="peer sr-only" checked={socratic} onChange={(e) => setSocratic(e.target.checked)} />
            <span className="h-6 w-11 rounded-full bg-line transition peer-checked:bg-accent" />
            <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-surface shadow transition peer-checked:translate-x-5" />
          </span>
        </label>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div>
              <p className="text-sm leading-relaxed text-muted">
                Pose une question sur cette notion. Le tuteur s&apos;appuie sur la fiche et sur les papiers clés.
              </p>
              <div className="mt-4 space-y-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    className="block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left text-sm transition hover:border-accent/50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="ml-8 rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[14.5px] text-paper">
                {m.content}
              </div>
            ) : (
              <div key={i} className="text-[14.5px]">
                {i === messages.length - 1 && busy && waking > 0 && <WakingBanner attempt={waking} />}
                {!m.content && !m.error && busy && i === messages.length - 1 && waking === 0 && (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <Loader2 className="size-4 animate-spin text-accent" /> Réflexion…
                  </p>
                )}
                {m.content && (
                  <Markdown maxCite={m.sources?.length ?? 0} onCite={(n) => {
                    const s = m.sources?.[n - 1];
                    if (s) window.open(s.url, "_blank", "noopener");
                  }}>
                    {m.content}
                  </Markdown>
                )}
                {m.error && (
                  <p className="mt-2 flex items-start gap-2 rounded-xl border border-bad/30 bg-bad/10 px-3 py-2 text-sm">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" /> {m.error}
                  </p>
                )}
                {m.sources && m.sources.length > 0 && m.content && (
                  <ol className="mt-3 space-y-1 border-t border-line pt-2 text-xs text-muted">
                    {m.sources.map((s) => (
                      <li key={s.n} className="truncate">
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
                          [{s.n}] {s.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ),
          )}
          <div ref={endRef} />
        </div>

        <form
          className="border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-1.5 pl-4 focus-within:border-accent/60">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={2}
              maxLength={4000}
              placeholder="Ta question…"
              aria-label="Question au tuteur"
              className="max-h-32 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-muted/70"
            />
            {busy ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="grid size-9 place-items-center rounded-full bg-ink text-paper"
                aria-label="Arrêter"
              >
                <Square className="size-3 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="grid size-9 place-items-center rounded-full bg-accent text-accent-ink disabled:opacity-35"
                aria-label="Envoyer"
              >
                <ArrowUp className="size-4" />
              </button>
            )}
          </div>
        </form>
      </aside>
    </>
  );
}
