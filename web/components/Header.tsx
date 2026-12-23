"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { countDue } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { href: "/recherche", label: "Recherche" },
  { href: "/apprendre", label: "Apprendre" },
  { href: "/reviser", label: "Réviser" },
  { href: "/guides", label: "Guides" },
] as const;

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="Carnet IA — accueil">
      <span className="grid size-8 place-items-center rounded-lg bg-ink font-serif text-[17px] font-semibold italic text-paper transition group-hover:bg-accent">
        c
      </span>
      <span className="hidden font-serif text-[19px] font-semibold tracking-tight sm:inline">
        Carnet <span className="text-accent">IA</span>
      </span>
    </Link>
  );
}

function DueBadge() {
  const { progress, ready } = useProgress();
  const due = ready ? countDue(progress) : 0;
  if (!due) return null;
  return (
    <span
      className="ml-1.5 rounded-full bg-accent px-1.5 py-px text-[11px] font-semibold tabular-nums text-accent-ink"
      aria-label={`${due} cartes à réviser`}
    >
      {due > 99 ? "99+" : due}
    </span>
  );
}

export function Header() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Navigation principale">
          {NAV.map(({ href, label }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center rounded-full px-2 py-1.5 text-[12.5px] font-medium transition sm:px-3 sm:text-sm ${
                  active ? "bg-ink text-paper" : "text-muted hover:bg-sunken hover:text-ink"
                }`}
              >
                {label}
                {href === "/reviser" && <DueBadge />}
              </Link>
            );
          })}
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
