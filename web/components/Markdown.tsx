"use client";

import { memo, type ComponentProps } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { linkCitations } from "@/lib/citations";

interface MarkdownProps {
  children: string;
  /** Rend les [n] cliquables ; appelé avec le numéro de la source. */
  onCite?: (n: number) => void;
  /** Survol d'une citation (null en sortie). */
  onCiteHover?: (n: number | null) => void;
  /** Nombre de sources disponibles : au-delà, [n] reste du texte. */
  maxCite?: number;
  activeCite?: number | null;
  className?: string;
}

/** Les LLM écrivent parfois \( \) et \[ \] : on les ramène à la syntaxe $ de remark-math. */
export function normalizeMath(md: string): string {
  return md
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => `$$${m}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m: string) => `$${m}$`);
}

const remarkPlugins = [remarkGfm, [remarkMath, { singleDollarTextMath: true }]] as ComponentProps<
  typeof ReactMarkdown
>["remarkPlugins"];
const rehypePlugins = [[rehypeKatex, { throwOnError: false, strict: "ignore" }]] as ComponentProps<
  typeof ReactMarkdown
>["rehypePlugins"];

function MarkdownImpl({ children, onCite, onCiteHover, maxCite, activeCite, className }: MarkdownProps) {
  const text = normalizeMath(onCite ? linkCitations(children, maxCite) : children);

  const components: Components = {
    a({ href, children: label }) {
      if (href?.startsWith("#cite-")) {
        const n = Number(href.slice(6));
        const active = activeCite === n;
        return (
          <button
            type="button"
            onClick={() => onCite?.(n)}
            onMouseEnter={() => onCiteHover?.(n)}
            onMouseLeave={() => onCiteHover?.(null)}
            onFocus={() => onCiteHover?.(n)}
            onBlur={() => onCiteHover?.(null)}
            aria-label={`Voir la source ${n}`}
            className={`mx-[1px] inline-grid h-[1.35em] min-w-[1.35em] -translate-y-[0.1em] place-items-center rounded-full px-1 align-middle font-sans text-[0.7em] font-semibold tabular-nums transition ${
              active ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent hover:bg-accent hover:text-accent-ink"
            }`}
          >
            {n}
          </button>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      );
    },
  };

  return (
    <div className={`prose-ai ${className ?? ""}`}>
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}

export const Markdown = memo(MarkdownImpl);
