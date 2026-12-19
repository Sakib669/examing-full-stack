"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { MathText } from "@/components/math-text";
import type { SolutionView } from "@/services/exam";

export const METHOD_LABELS: Record<string, string> = {
  STANDARD: "মূল পদ্ধতি",
  SHORTCUT: "শর্টকাট ট্রিক",
  ALTERNATIVE: "বিকল্প পদ্ধতি",
  CONCEPTUAL: "ধারণা",
};

export function SolutionTabs({ solutions }: { solutions: SolutionView[] }) {
  if (solutions.length === 0) {
    return (
      <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-sm text-muted">
        এই প্রশ্নের সমাধান এখনো যোগ করা হয়নি।
      </p>
    );
  }

  const defaultValue = String(solutions[0]?.id ?? "0");

  return (
    <Tabs.Root defaultValue={defaultValue}>
      <Tabs.List
        aria-label="সমাধানের পদ্ধতি"
        className="flex gap-1 overflow-x-auto rounded-lg bg-surface-2 p-1"
      >
        {solutions.map((solution, index) => (
          <Tabs.Trigger
            key={solution.id}
            value={String(solution.id)}
            className="inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-semibold text-muted transition-colors data-[state=active]:bg-surface data-[state=active]:text-brand-strong data-[state=active]:shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
          >
            {solution.titleBn || METHOD_LABELS[solution.methodType] || `পদ্ধতি ${index + 1}`}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {solutions.map((solution) => (
        <Tabs.Content key={solution.id} value={String(solution.id)} className="pt-3 focus:outline-none">
          <div className="text-[15px] leading-relaxed text-ink">
            <MathText text={solution.contentText} />
          </div>
          {solution.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={solution.imageUrl}
              alt={solution.titleBn || "সমাধানের ছবি"}
              className="mt-3 max-h-80 w-auto rounded-lg border border-line bg-white p-2"
              loading="lazy"
            />
          ) : null}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
