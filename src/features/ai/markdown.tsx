"use client";

import "katex/dist/katex.min.css";

import { memo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import type { ContextSource } from "@/lib/ai/context";
import { cn } from "@/lib/utils";

type MdNode = { type: string; value?: string; children?: MdNode[]; data?: Record<string, unknown> };

/** Turns "[2]" in plain text into citation nodes, leaving code and links alone. */
function remarkCitations() {
  const walk = (node: MdNode) => {
    if (!node.children || node.type === "link" || node.type === "inlineCode" || node.type === "code") return;
    const next: MdNode[] = [];
    for (const child of node.children) {
      if (child.type !== "text" || !child.value || !/\[\d{1,2}\]/.test(child.value)) {
        walk(child);
        next.push(child);
        continue;
      }
      const parts = child.value.split(/(\[\d{1,2}\])/);
      for (const part of parts) {
        const match = /^\[(\d{1,2})\]$/.exec(part);
        if (match) {
          next.push({ type: "citation", data: { hName: "cite", hProperties: { "data-n": match[1] } }, children: [{ type: "text", value: match[1] }] });
        } else if (part) next.push({ type: "text", value: part });
      }
    }
    node.children = next;
  };
  return (tree: MdNode) => walk(tree);
}

function textOf(children: ReactNode): string {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.map(textOf).join("");
  return "";
}

/**
 * Renders an AI answer. Raw HTML in the answer is never rendered. In "note"
 * mode maths becomes the note editor's formula nodes, for saving as a note.
 */
export const Markdown = memo(function Markdown({
  text,
  sources = [],
  mode = "display",
  className,
}: {
  text: string;
  sources?: ContextSource[];
  mode?: "display" | "note";
  className?: string;
}) {
  const components: Components = {
    a: ({ href, children }) => (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow">
        {children}
      </a>
    ),
    cite: ({ node, children }) => {
      const n = Number((node?.properties as Record<string, unknown> | undefined)?.dataN ?? textOf(children));
      const source = sources.find((s) => s.n === n);
      if (mode === "note") return <span>[{source ? source.title : n}]</span>;
      return (
        <sup
          title={source ? source.title : `Source ${n}`}
          className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-primary/15 px-1 align-super text-[10px] font-semibold text-primary not-italic"
        >
          {n}
        </sup>
      );
    },
    table: ({ children }) => (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    ),
  };
  if (mode === "note") {
    components.code = ({ className: codeClass, children }) => {
      if (codeClass?.includes("math-inline")) return <span data-type="inline-math" data-latex={textOf(children)} />;
      if (codeClass?.includes("math-display")) return <div data-type="block-math" data-latex={textOf(children)} />;
      return <code className={codeClass}>{children}</code>;
    };
    components.pre = ({ children, node }) => {
      const first = node?.children?.[0] as { properties?: { className?: string[] } } | undefined;
      if (first?.properties?.className?.includes("math-display")) return <>{children}</>;
      return <pre>{children}</pre>;
    };
  }

  return (
    <div className={cn("pulsera-prose ai-answer", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkCitations]}
        rehypePlugins={mode === "display" ? [[rehypeKatex, { throwOnError: false, strict: false }]] : []}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
});
