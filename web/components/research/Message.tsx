"use client";

import { AlertTriangle, Check, Copy, Loader2, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { Markdown } from "@/components/Markdown";
import type { Turn } from "@/lib/research";
import { SourceCard } from "./SourceCard";
import { WakingBanner } from "./WakingBanner";

interface MessageProps {
  turn: Turn;
  wakingAttempt: number;
  selected: boolean;
  activeCite: number | null;
  onCite: (turnId: string, n: number) => void;
  onCiteHover: (turnId: string, n: number | null) => void;
  onSelect: (turnId: string) => void;
  onRetry: (question: string) => void;
}

const STATUS_LABEL: Partial<Record<Turn["status"], string>> = {
  searching: "Recherche dans les articles…",
  streaming: "Rédaction de la réponse…",
};

export function Message({
  turn,
  wakingAttempt,
  selected,
  activeCite,
  onCite,
  onCiteHover,
  onSelect,
  onRetry,
}: MessageProps) {
  const [copied, setCopied] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  const cite = (n: number) => {
    onCite(turn.id, n);
    const strip = stripRef.current;
    if (strip && strip.offsetParent !== null) {
      strip.querySelector(`[data-source="${n}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  };
  const busy = turn.status === "searching" || turn.status === "streaming" || turn.status === "waking";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(turn.answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* presse-papiers refusé */
    }
  };

  return (
    <section
      className={`animate-rise border-l-2 pl-5 transition sm:pl-6 ${selected ? "border-accent" : "border-transparent"}`}
      onClick={() => onSelect(turn.id)}
      aria-busy={busy}
    >
      <h2 className="font-serif text-[22px] font-semibold leading-snug tracking-tight">{turn.question}</h2>

      <div className="mt-4 space-y-4">
        {turn.status === "waking" && <WakingBanner attempt={wakingAttempt} />}

        {STATUS_LABEL[turn.status] && !turn.answer && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Loader2 className="size-4 animate-spin text-accent" />
            {turn.status === "streaming" && turn.sources.length
              ? `${turn.sources.length} passages trouvés, rédaction…`
              : STATUS_LABEL[turn.status]}
          </p>
        )}

        {turn.answer && (
          <div className={turn.status === "streaming" ? "caret-last" : ""}>
            <Markdown
              onCite={cite}
              onCiteHover={(n) => onCiteHover(turn.id, n)}
              maxCite={turn.sources.length}
              activeCite={selected ? activeCite : null}
            >
              {turn.answer}
            </Markdown>
          </div>
        )}

        {turn.status === "error" && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-bad/30 bg-bad/10 px-4 py-3 text-sm"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" />
            <div className="flex-1">
              <p>{turn.error ?? "Une erreur est survenue."}</p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetry(turn.question);
                }}
                className="mt-2 flex items-center gap-1.5 font-medium text-accent hover:underline"
              >
                <RotateCcw className="size-3.5" /> Réessayer
              </button>
            </div>
          </div>
        )}

        {turn.status === "stopped" && <p className="text-xs italic text-muted">Réponse interrompue.</p>}

        {(turn.status === "done" || turn.status === "stopped") && turn.answer && (
          <div className="flex items-center gap-3 text-xs text-muted">
            <button type="button" onClick={copy} className="flex items-center gap-1 hover:text-ink">
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copié" : "Copier"}
            </button>
            {turn.sources.some((s) => s.live) && (
              <span>· Certaines sources viennent d&apos;une recherche en direct (résumés seulement).</span>
            )}
          </div>
        )}

        {/* Sources en ligne sur mobile ; panneau latéral sur grand écran. */}
        {turn.sources.length > 0 && (
          <div ref={stripRef} className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 lg:hidden">
            {turn.sources.map((s) => (
              <SourceCard key={s.n} source={s} compact active={selected && activeCite === s.n} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
