import { Loader2 } from "lucide-react";

export function WakingBanner({ attempt }: { attempt: number }) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-ink"
    >
      <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-warn" />
      <div>
        <p className="font-medium">Le serveur se réveille…</p>
        <p className="mt-0.5 text-muted">
          Hébergé gratuitement, il s&apos;endort quand personne ne l&apos;utilise. Ça prend jusqu&apos;à une minute
          {attempt > 1 ? ` (tentative ${attempt + 1})` : ""}. Le mode Apprendre reste disponible pendant ce temps.
        </p>
      </div>
    </div>
  );
}
