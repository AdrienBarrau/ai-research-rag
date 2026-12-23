"use client";

import { Check, Copy } from "lucide-react";
import { memo, useState, type ComponentProps, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { linkCitations } from "@/lib/citations";
import { normalizeMath } from "@/lib/markdown";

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
  /** Ajoute un bouton « Copier » sur les blocs de code. */
  copyCode?: boolean;
}

const remarkPlugins = [remarkGfm, [remarkMath, { singleDollarTextMath: true }]] as ComponentProps<
  typeof ReactMarkdown
>["remarkPlugins"];
const rehypePlugins = [[rehypeKatex, { throwOnError: false, strict: "ignore" }]] as ComponentProps<
  typeof ReactMarkdown
>["rehypePlugins"];

interface HastNode {
  type: string;
  value?: string;
  children?: HastNode[];
}

function hastText(n: HastNode): string {
  return n.type === "text" ? (n.value ?? "") : (n.children ?? []).map(hastText).join("");
}

function CodeBlock({ text, children }: { text: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.replace(/\n$/, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // presse-papiers refusé : on ne fait rien
    }
  };
  return (
    <div className="group/code relative">
      <pre>{children}</pre>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copié" : "Copier le code"}
        className="absolute right-2 top-2 flex items-center gap-1 rounded-md border border-line bg-surface/90 px-2 py-1 font-sans text-[11.5px] font-medium text-muted opacity-100 transition hover:text-ink sm:opacity-0 sm:group-hover/code:opacity-100 sm:focus-visible:opacity-100"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? "Copié" : "Copier"}
      </button>
    </div>
  );
}

function MarkdownImpl({ children, onCite, onCiteHover, maxCite, activeCite, className, copyCode }: MarkdownProps) {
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
  if (copyCode) {
    components.pre = ({ node, children: inner }) => (
      <CodeBlock text={node ? hastText(node as unknown as HastNode) : ""}>{inner}</CodeBlock>
    );
  }

  return (
    <div className={`prose-ai ${className ?? ""}`}>
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}

export const Markdown = memo(MarkdownImpl);
