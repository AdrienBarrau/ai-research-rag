"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Filet de sécurité : une erreur de rendu affiche cette page au lieu d'un écran blanc. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="font-serif text-3xl text-ink">Quelque chose s&apos;est mal passé.</p>
      <p className="mt-4 leading-relaxed text-muted">
        Ta progression reste enregistrée dans ce navigateur. Tu peux réessayer, ou revenir à l&apos;accueil.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:opacity-90"
        >
          Réessayer
        </button>
        <Link
          href="/"
          className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-sunken"
        >
          Accueil
        </Link>
      </div>
    </div>
  );
}
