"use client";

import { Gauge, Zap } from "lucide-react";
import { PERIODS, type Period, type SearchMode } from "@/lib/research";

export interface DomainOption {
  id: string;
  title: string;
}

interface FiltersProps {
  period: Period;
  onPeriod: (p: Period) => void;
  domain: string;
  onDomain: (d: string) => void;
  mode: SearchMode;
  onMode: (m: SearchMode) => void;
  domains: DomainOption[];
}

export function Filters({ period, onPeriod, domain, onDomain, mode, onMode, domains }: FiltersProps) {
  return (
    <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 text-[13px] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
      <div className="flex shrink-0 rounded-full border border-line bg-surface p-0.5" role="radiogroup" aria-label="Période">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={period === p.id}
            onClick={() => onPeriod(p.id)}
            className={`whitespace-nowrap rounded-full px-3 py-1 transition ${
              period === p.id ? "bg-ink text-paper" : "text-muted hover:text-ink"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <select
        value={domain}
        onChange={(e) => onDomain(e.target.value)}
        aria-label="Domaine"
        className="max-w-[190px] shrink-0 cursor-pointer rounded-full border border-line bg-surface px-3 py-1.5 text-muted transition hover:text-ink"
      >
        <option value="">Tous les domaines</option>
        {domains.map((d) => (
          <option key={d.id} value={d.id}>
            {d.title}
          </option>
        ))}
      </select>

      <div className="flex shrink-0 rounded-full border border-line bg-surface p-0.5 sm:ml-auto" role="radiogroup" aria-label="Mode">
        <button
          type="button"
          role="radio"
          aria-checked={mode === "fast"}
          onClick={() => onMode("fast")}
          title="Recherche directe, réponse en quelques secondes"
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition ${
            mode === "fast" ? "bg-ink text-paper" : "text-muted hover:text-ink"
          }`}
        >
          <Zap className="size-3.5" /> Rapide
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === "deep"}
          onClick={() => onMode("deep")}
          title="Reformule la question, cherche plus large, reclasse les passages et complète en direct si besoin"
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 transition ${
            mode === "deep" ? "bg-ink text-paper" : "text-muted hover:text-ink"
          }`}
        >
          <Gauge className="size-3.5" /> Approfondi
        </button>
      </div>
    </div>
  );
}
