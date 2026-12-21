import { Wand2 } from "lucide-react";

export function DraftBadge({ className = "" }: { className?: string }) {
  return (
    <span
      title="Fiche générée automatiquement à partir des papiers clés, non relue : vérifie les points importants."
      className={`inline-flex items-center gap-1 rounded-full border border-warn/30 bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn ${className}`}
    >
      <Wand2 className="size-3" /> généré automatiquement
    </span>
  );
}
