"use client";

import { useMemo } from "react";
import katex from "katex";

const TOKEN_PATTERN = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

function renderMath(expression: string, displayMode: boolean): string {
  return katex.renderToString(expression, {
    displayMode,
    throwOnError: false,
    trust: false,
    strict: "ignore",
    output: "html",
  });
}

export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => {
    const chunks: Array<{ type: "text" | "inline" | "block"; value: string }> = [];
    let lastIndex = 0;
    for (const match of text.matchAll(TOKEN_PATTERN)) {
      const index = match.index ?? 0;
      if (index > lastIndex) {
        chunks.push({ type: "text", value: text.slice(lastIndex, index) });
      }
      const token = match[0];
      if (token.startsWith("$$")) {
        chunks.push({ type: "block", value: token.slice(2, -2).trim() });
      } else {
        chunks.push({ type: "inline", value: token.slice(1, -1).trim() });
      }
      lastIndex = index + token.length;
    }
    if (lastIndex < text.length) {
      chunks.push({ type: "text", value: text.slice(lastIndex) });
    }
    return chunks;
  }, [text]);

  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (part.type === "text") {
          return <span key={index}>{part.value}</span>;
        }
        const html = renderMath(part.value, part.type === "block");
        if (part.type === "block") {
          return (
            <span
              key={index}
              className="my-1 block overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </span>
  );
}
