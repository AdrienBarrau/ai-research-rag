interface MasteryRingProps {
  value: number;
  size?: number;
  stroke?: number;
  label?: boolean;
  /** Nom lu par les lecteurs d'écran. */
  name?: string;
}

/** Anneau de maîtrise 0–1 (SVG). */
export function MasteryRing({ value, size = 40, stroke = 4, label = true, name = "Maîtrise" }: MasteryRingProps) {
  const v = Math.max(0, Math.min(1, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.round(v * 100);
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${name} ${pct} %`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={v >= 0.8 ? "var(--good)" : "var(--accent)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      {label && (
        <span className="absolute text-[10px] font-semibold tabular-nums text-muted" aria-hidden>
          {pct}
        </span>
      )}
    </span>
  );
}
