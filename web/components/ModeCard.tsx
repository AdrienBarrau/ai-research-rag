import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

interface ModeCardProps {
  href: string;
  eyebrow: string;
  title: string;
  description: string;
  points: string[];
  cta: string;
  icon: ReactNode;
  /** Petit encart visuel en bas de carte (aperçu). */
  preview?: ReactNode;
  delay?: number;
}

export function ModeCard({ href, eyebrow, title, description, points, cta, icon, preview, delay = 0 }: ModeCardProps) {
  return (
    <Link
      href={href}
      style={{ animationDelay: `${delay}ms` }}
      className="animate-rise group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface p-7 shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent/50 sm:p-8"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent transition group-hover:bg-accent group-hover:text-accent-ink">
          {icon}
        </span>
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{eyebrow}</span>
      </div>
      <h2 className="mt-6 font-serif text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">{title}</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">{description}</p>
      <ul className="mt-5 space-y-2 text-[14.5px]">
        {points.map((p) => (
          <li key={p} className="flex gap-2.5">
            <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      {preview && <div className="mt-6">{preview}</div>}
      <span className="mt-auto flex items-center gap-2 pt-7 text-sm font-semibold text-accent">
        {cta}
        <ArrowRight className="size-4 transition group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
