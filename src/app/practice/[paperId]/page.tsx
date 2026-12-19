"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  CheckCircle,
  Exam,
  Lightbulb,
  XCircle,
} from "@phosphor-icons/react";
import { MathText } from "@/components/math-text";
import { ReportDialog } from "@/components/report-dialog";
import { SolutionTabs } from "@/components/solution-tabs";
import { buttonVariants } from "@/components/ui/button";
import { toBn } from "@/lib/bn";
import { cn } from "@/lib/cn";
import type { PracticePageResponse } from "@/services/exam";

const PAGE_LIMIT = 50;

type PracticeItem = PracticePageResponse["items"][number];

type SectionGroup = {
  id: number;
  titleBn: string;
  subjectNameBn: string;
  marksPerQuestion: string;
  negativeMark: string;
  items: PracticeItem[];
};

export default function PracticePage() {
  const params = useParams<{ paperId: string }>();
  const paperId = Number(params.paperId);
  const validId = Number.isInteger(paperId) && paperId > 0;

  const [paper, setPaper] = useState<PracticePageResponse["paper"] | null>(null);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [items, setItems] = useState<PracticeItem[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<"ALL" | number>("ALL");
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listTopRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(async () => {
    if (!validId) return;
    let cursor: string | null = null;
    const collected: PracticeItem[] = [];
    let paperMeta: PracticePageResponse["paper"] | null = null;
    let total = 0;

    // Fetch all pages respecting the API limit=50 cap (90 questions = 2 calls).
    for (let page = 0; page < 20; page += 1) {
      const query = new URLSearchParams({ limit: String(PAGE_LIMIT) });
      if (cursor) query.set("cursor", cursor);
      const response = await fetch(`/api/v1/papers/${paperId}/practice?${query.toString()}`);
      const payload = (await response.json().catch(() => ({}))) as
        | PracticePageResponse
        | { error?: { message?: string } };
      if (!response.ok || !("items" in payload)) {
        throw new Error("error" in payload ? payload.error?.message ?? "প্রশ্ন আনা যায়নি" : "প্রশ্ন আনা যায়নি");
      }
      paperMeta = payload.paper;
      total = payload.totalQuestions;
      collected.push(...payload.items);
      if (!payload.nextCursor || payload.items.length === 0) break;
      cursor = payload.nextCursor;
    }

    if (paperMeta) setPaper(paperMeta);
    setTotalQuestions(total || collected.length);
    setItems(collected);
  }, [paperId, validId]);

  useEffect(() => {
    if (!validId) {
      setLoading(false);
      setError("পেপার আইডি ঠিক নেই।");
      return;
    }
    setLoading(true);
    loadAll()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "প্রশ্ন আনা যায়নি"))
      .finally(() => setLoading(false));
  }, [loadAll, validId]);

  const sections = useMemo<SectionGroup[]>(() => {
    const map = new Map<number, SectionGroup>();
    for (const item of items) {
      let group = map.get(item.section.id);
      if (!group) {
        group = {
          id: item.section.id,
          titleBn: item.section.titleBn,
          subjectNameBn: item.section.subjectNameBn,
          marksPerQuestion: item.section.marksPerQuestion,
          negativeMark: item.section.negativeMark,
          items: [],
        };
        map.set(item.section.id, group);
      }
      group.items.push(item);
    }
    return [...map.values()];
  }, [items]);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="h-28 animate-pulse rounded-xl border border-line bg-surface" />
        <div className="mt-4 h-48 animate-pulse rounded-xl border border-line bg-surface" />
        <div className="mt-3 h-48 animate-pulse rounded-xl border border-line bg-surface" />
      </main>
    );
  }

  if (error || !paper) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft p-5 text-sm text-danger">
          {error ?? "পেপার পাওয়া যায়নি"}
        </p>
        <Link href="/" className={buttonVariants({ variant: "secondary", className: "mt-3" })}>
          হোমে যাও
        </Link>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="rounded-xl border border-line bg-surface p-5 text-sm">
          এই পেপারে এখনো কোনো প্রশ্ন যোগ করা হয়নি।
        </p>
        <Link href={`/institutions/${paper.institution.slug}`} className={buttonVariants({ variant: "secondary", className: "mt-3" })}>
          <ArrowLeft size={17} />
          পেপারের তালিকায় যাও
        </Link>
      </main>
    );
  }

  const answeredCount = Object.keys(selected).length;
  const visibleSections =
    activeSectionId === "ALL"
      ? sections
      : sections.filter((section) => section.id === activeSectionId);

  function selectTab(next: "ALL" | number) {
    setActiveSectionId(next);
    requestAnimationFrame(() => {
      listTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-12 pt-4 sm:pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/institutions/${paper.institution.slug}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft size={17} />
          {paper.institution.nameBn}
        </Link>
        <div className="flex items-center gap-2">
          {answeredCount > 0 ? (
            <button
              type="button"
              onClick={() => setSelected({})}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-muted hover:bg-chip hover:text-ink"
            >
              <ArrowCounterClockwise size={14} />
              সব রিসেট
            </button>
          ) : null}
          <Link href={`/exam/${paper.id}`} className={buttonVariants({ variant: "soft", size: "sm" })}>
            <Exam size={16} weight="duotone" />
            পরীক্ষা মোড
          </Link>
        </div>
      </div>

      <header className="sticky top-0 z-20 -mx-4 mt-2 border-y border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand">প্র্যাকটিস মোড</p>
            <h1 className="font-display text-lg font-bold leading-snug tracking-tight sm:text-xl">
              {paper.unitOrGroup} · {toBn(paper.sessionLabel)}
            </h1>
            <p className="text-xs text-muted">
              {paper.shiftLabel}
              {paper.sourceNoteBn ? ` · ${paper.sourceNoteBn}` : ""}
            </p>
          </div>
          <span className="rounded-full bg-chip px-2.5 py-1 font-mono text-xs font-semibold text-ink">
            চর্চা {toBn(answeredCount)} / {toBn(totalQuestions)}
          </span>
        </div>

        <nav aria-label="বিষয় বাছাই" className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => selectTab("ALL")}
            aria-pressed={activeSectionId === "ALL"}
            className={cn(
              "min-h-9 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors",
              activeSectionId === "ALL"
                ? "border-brand bg-brand text-brand-on"
                : "border-line bg-surface text-ink hover:bg-chip",
            )}
          >
            সব বিষয় ({toBn(items.length)})
          </button>
          {sections.map((section) => {
            const done = section.items.filter((q) => Boolean(selected[q.id])).length;
            const active = activeSectionId === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => selectTab(section.id)}
                aria-pressed={active}
                className={cn(
                  "min-h-9 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors",
                  active
                    ? "border-brand bg-brand text-brand-on"
                    : "border-line bg-surface text-ink hover:bg-chip",
                )}
              >
                {section.titleBn} ({toBn(done)}/{toBn(section.items.length)})
              </button>
            );
          })}
        </nav>
      </header>

      <div ref={listTopRef} className="scroll-mt-36" />

      <div className="mt-4 space-y-6">
        {visibleSections.map((section) => {
          const done = section.items.filter((q) => Boolean(selected[q.id])).length;
          const seenPassageIds = new Set<number>();

          return (
            <section
              key={section.id}
              aria-labelledby={`practice-sec-${section.id}`}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-soft px-4 py-3">
                <div className="min-w-0">
                  <h2
                    id={`practice-sec-${section.id}`}
                    className="font-display text-base font-bold text-brand-strong sm:text-lg"
                  >
                    {section.titleBn}
                  </h2>
                  <p className="text-xs font-medium text-muted">
                    {section.subjectNameBn} · {toBn(section.items.length)}টি প্রশ্ন · {toBn(section.marksPerQuestion)} নম্বর
                    {Number(section.negativeMark) > 0 ? ` · ভুলে -${toBn(section.negativeMark)}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-brand/25 bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-ink">
                  {toBn(done)}/{toBn(section.items.length)} দেখা হয়েছে
                </span>
              </div>

              {section.items.map((question) => {
                const chosenKey = selected[question.id] ?? null;
                const revealed = Boolean(chosenKey);
                const isCorrect = chosenKey === question.correctKey;
                const showPassage = question.passage && !seenPassageIds.has(question.passage.id);
                if (question.passage) seenPassageIds.add(question.passage.id);

                return (
                  <div key={question.id} className="space-y-3">
                    {showPassage && question.passage ? (
                      <div className="rounded-xl border border-line bg-surface-2 p-3.5 text-sm leading-relaxed">
                        {question.passage.titleBn ? (
                          <p className="mb-1 font-display font-bold">{question.passage.titleBn}</p>
                        ) : null}
                        <MathText text={question.passage.contentText} />
                        {question.passage.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={question.passage.imageUrl} alt="" className="mt-2 max-h-72 w-auto rounded-lg border border-line bg-white p-2" />
                        ) : null}
                      </div>
                    ) : null}

                    <article className="rounded-xl border border-line bg-surface p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-xs font-semibold text-ink">
                          প্রশ্ন {toBn(question.questionNo)}
                        </span>
                        <span className="text-xs text-muted">
                          উত্তর বাছলেই সমাধান দেখা যাবে
                        </span>
                      </div>

                      <div className="mt-2.5 text-[16px] font-medium leading-relaxed">
                        <MathText text={question.bodyText} />
                      </div>
                      {question.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={question.imageUrl}
                          alt={`প্রশ্ন ${toBn(question.questionNo)}-এর ছবি`}
                          className="mt-3 max-h-72 w-auto rounded-lg border border-line bg-white p-2"
                        />
                      ) : null}

                      <div className="mt-3.5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="উত্তর বাছো">
                        {question.options.map((option) => {
                          const isOptionCorrect = option.key === question.correctKey;
                          const isChosen = option.key === chosenKey;
                          return (
                            <button
                              key={option.key}
                              type="button"
                              role="radio"
                              aria-checked={isChosen}
                              disabled={revealed}
                              onClick={() => setSelected((state) => ({ ...state, [question.id]: option.key }))}
                              className={cn(
                                "flex min-h-[52px] w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-default",
                                !revealed && "border-line bg-surface hover:bg-chip",
                                revealed && isOptionCorrect && "border-ok/60 bg-ok-soft",
                                revealed && isChosen && !isOptionCorrect && "border-danger/60 bg-danger-soft",
                                revealed && !isChosen && !isOptionCorrect && "border-line bg-surface opacity-80",
                              )}
                            >
                              <span
                                className={cn(
                                  "grid h-7 w-7 shrink-0 place-items-center rounded-full border font-display text-xs font-bold",
                                  revealed && isOptionCorrect
                                    ? "border-ok bg-ok text-white dark:text-[#052e16]"
                                    : revealed && isChosen && !isOptionCorrect
                                      ? "border-danger bg-danger text-white"
                                      : "border-line bg-surface-2 text-ink",
                                )}
                              >
                                {option.key}
                              </span>
                              <span className="min-w-0 flex-1 text-[15px] leading-relaxed">
                                <MathText text={option.text} />
                                {option.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={option.imageUrl}
                                    alt={`অপশন ${option.key}`}
                                    className="mt-1.5 max-h-24 w-auto rounded-md border border-line bg-white object-contain p-1"
                                  />
                                ) : null}
                              </span>
                              {revealed && isOptionCorrect ? <CheckCircle size={20} weight="fill" className="shrink-0 text-ok" /> : null}
                              {revealed && isChosen && !isOptionCorrect ? <XCircle size={20} weight="fill" className="shrink-0 text-danger" /> : null}
                            </button>
                          );
                        })}
                      </div>

                      {revealed ? (
                        <div className="mt-3.5 space-y-2.5">
                          <div
                            className={cn(
                              "flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold",
                              isCorrect ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger",
                            )}
                          >
                            {isCorrect ? (
                              <CheckCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
                            ) : (
                              <XCircle size={18} weight="fill" className="mt-0.5 shrink-0" />
                            )}
                            <span>
                              {isCorrect ? "সঠিক হয়েছে!" : `ঠিক হয়নি। সঠিক উত্তর: ${question.correctKey}`}
                              <span className="mt-0.5 block text-xs font-medium opacity-90">
                                {Number(question.section.negativeMark) > 0 && !isCorrect
                                  ? `পরীক্ষায় এই ভুলের জন্য ${toBn(question.section.negativeMark)} নম্বর কাটা যেত।`
                                  : "প্র্যাকটিসে নম্বর কাটে না।"}
                              </span>
                            </span>
                          </div>

                          <div className="rounded-lg border border-line p-3.5">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                                <Lightbulb size={15} className="text-brand" />
                                সমাধান
                              </p>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelected((state) => {
                                      const next = { ...state };
                                      delete next[question.id];
                                      return next;
                                    })
                                  }
                                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-muted hover:bg-chip hover:text-ink"
                                >
                                  <ArrowCounterClockwise size={14} />
                                  আবার চেষ্টা
                                </button>
                                <ReportDialog questionId={question.id} />
                              </div>
                            </div>
                            <SolutionTabs solutions={question.solutions} />
                          </div>
                        </div>
                      ) : null}
                    </article>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </main>
  );
}
