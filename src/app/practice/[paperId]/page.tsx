"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowCounterClockwise,
  CheckCircle,
  Exam,
  Lightbulb,
  XCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { MathText } from "@/components/math-text";
import { ReportDialog } from "@/components/report-dialog";
import { SolutionTabs } from "@/components/solution-tabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { toBn } from "@/lib/bn";
import { cn } from "@/lib/cn";
import type { PracticePageResponse } from "@/services/exam";

const PAGE_LIMIT = 5;

export default function PracticePage() {
  const params = useParams<{ paperId: string }>();
  const paperId = Number(params.paperId);
  const validId = Number.isInteger(paperId) && paperId > 0;

  const [paper, setPaper] = useState<PracticePageResponse["paper"] | null>(null);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [items, setItems] = useState<PracticePageResponse["items"]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (cursor?: string | null) => {
      if (!validId) return 0;
      const query = new URLSearchParams({ limit: String(PAGE_LIMIT) });
      if (cursor) query.set("cursor", cursor);
      const response = await fetch(`/api/v1/papers/${paperId}/practice?${query.toString()}`);
      const payload = (await response.json().catch(() => ({}))) as
        | PracticePageResponse
        | { error?: { message?: string } };
      if (!response.ok || !("items" in payload)) {
        throw new Error("error" in payload ? payload.error?.message ?? "প্রশ্ন আনা যায়নি" : "প্রশ্ন আনা যায়নি");
      }
      setPaper(payload.paper);
      setTotalQuestions(payload.totalQuestions);
      setNextCursor(payload.nextCursor);
      setItems((current) => (cursor ? [...current, ...payload.items] : payload.items));
      return payload.items.length;
    },
    [paperId, validId],
  );

  useEffect(() => {
    if (!validId) {
      setLoading(false);
      setError("পেপার আইডি ঠিক নেই।");
      return;
    }
    setLoading(true);
    loadPage(null)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "প্রশ্ন আনা যায়নি"))
      .finally(() => setLoading(false));
  }, [loadPage, validId]);

  async function goNext() {
    if (index < items.length - 1) {
      setIndex((value) => value + 1);
      return;
    }
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const added = await loadPage(nextCursor);
      if (added > 0) setIndex((value) => value + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "প্রশ্ন আনা যায়নি");
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="h-28 animate-pulse rounded-xl border border-line bg-surface" />
        <div className="mt-4 h-64 animate-pulse rounded-xl border border-line bg-surface" />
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

  const current = items[index];

  if (!current) {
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

  const chosenKey = selected[current.id] ?? null;
  const revealed = Boolean(chosenKey);
  const isCorrect = chosenKey === current.correctKey;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-4 sm:pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/institutions/${paper.institution.slug}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted hover:text-ink"
        >
          <ArrowLeft size={17} />
          {paper.institution.nameBn}
        </Link>
        <Link href={`/exam/${paper.id}`} className={buttonVariants({ variant: "soft", size: "sm" })}>
          <Exam size={16} weight="duotone" />
          পরীক্ষা মোডে যাও
        </Link>
      </div>

      <header className="mt-2 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand">প্র্যাকটিস মোড</p>
            <h1 className="font-display text-xl font-bold leading-snug tracking-tight">
              {paper.unitOrGroup} · {toBn(paper.sessionLabel)}
            </h1>
            <p className="text-sm text-muted">
              {paper.shiftLabel}
              {paper.sourceNoteBn ? ` · ${paper.sourceNoteBn}` : ""}
            </p>
          </div>
          <span className="rounded-full bg-chip px-2.5 py-1 font-mono text-xs font-semibold text-ink">
            {toBn(index + 1)} / {toBn(totalQuestions)}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-brand transition-[width]"
            style={{ width: `${totalQuestions ? ((index + 1) / totalQuestions) * 100 : 0}%` }}
          />
        </div>
      </header>

      <article className="mt-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong">
            {current.section.titleBn}
          </span>
          <span className="text-xs font-medium text-muted">
            {current.section.subjectNameBn} · {toBn(current.section.marksPerQuestion)} নম্বর
            {Number(current.section.negativeMark) > 0 ? ` · ভুলে -${toBn(current.section.negativeMark)}` : ""}
          </span>
        </div>

        {current.passage ? (
          <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3.5 text-sm leading-relaxed">
            {current.passage.titleBn ? (
              <p className="mb-1 font-display font-bold">{current.passage.titleBn}</p>
            ) : null}
            <MathText text={current.passage.contentText} />
            {current.passage.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.passage.imageUrl} alt="" className="mt-2 max-h-72 w-auto rounded-lg border border-line bg-white p-2" />
            ) : null}
          </div>
        ) : null}

        <div className="mt-3 text-[16px] font-medium leading-relaxed">
          <MathText text={current.bodyText} />
        </div>
        {current.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current.imageUrl}
            alt={`প্রশ্ন ${toBn(current.questionNo)}-এর ছবি`}
            className="mt-3 max-h-72 w-auto rounded-lg border border-line bg-white p-2"
          />
        ) : null}

        <div className="mt-4 space-y-2" role="radiogroup" aria-label="উত্তর বাছো">
          {current.options.map((option) => {
            const isOptionCorrect = option.key === current.correctKey;
            const isChosen = option.key === chosenKey;
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={isChosen}
                disabled={revealed}
                onClick={() => setSelected((state) => ({ ...state, [current.id]: option.key }))}
                className={cn(
                  "flex min-h-[54px] w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors disabled:cursor-default",
                  !revealed && "border-line bg-surface hover:bg-chip",
                  revealed && isOptionCorrect && "border-ok/60 bg-ok-soft",
                  revealed && isChosen && !isOptionCorrect && "border-danger/60 bg-danger-soft",
                  revealed && !isChosen && !isOptionCorrect && "border-line bg-surface opacity-80",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-full border font-display text-sm font-bold",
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
                </span>
                {revealed && isOptionCorrect ? <CheckCircle size={22} weight="fill" className="shrink-0 text-ok" /> : null}
                {revealed && isChosen && !isOptionCorrect ? <XCircle size={22} weight="fill" className="shrink-0 text-danger" /> : null}
              </button>
            );
          })}
        </div>

        {revealed ? (
          <div className="mt-4 space-y-3">
            <div
              className={cn(
                "flex items-start gap-2 rounded-lg px-3.5 py-3 text-sm font-semibold",
                isCorrect ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger",
              )}
            >
              {isCorrect ? (
                <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0" />
              ) : (
                <XCircle size={20} weight="fill" className="mt-0.5 shrink-0" />
              )}
              <span>
                {isCorrect ? "সঠিক হয়েছে!" : `ঠিক হয়নি। সঠিক উত্তর: ${current.correctKey}`}
                <span className="mt-0.5 block text-xs font-medium opacity-90">
                  {Number(current.section.negativeMark) > 0 && !isCorrect
                    ? `পরীক্ষায় এই ভুলের জন্য ${toBn(current.section.negativeMark)} নম্বর কাটা যেত।`
                    : "সমাধান পড়ে বুঝে নাও, তারপর পরের প্রশ্নে যাও।"}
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
                        delete next[current.id];
                        return next;
                      })
                    }
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-muted hover:bg-chip hover:text-ink"
                  >
                    <ArrowCounterClockwise size={14} />
                    আবার চেষ্টা
                  </button>
                  <ReportDialog questionId={current.id} />
                </div>
              </div>
              <SolutionTabs solutions={current.solutions} />
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted">
            একটি উত্তর বাছলেই সঠিক উত্তর ও সমাধান দেখা যাবে। ভুল হলেও চিন্তা নেই — প্র্যাকটিসে নম্বর কাটে না।
          </p>
        )}
      </article>

      <div className="mt-4 flex items-center gap-2">
        <Button
          variant="secondary"
          size="lg"
          className="flex-1"
          onClick={() => setIndex((value) => Math.max(0, value - 1))}
          disabled={index === 0}
        >
          <ArrowLeft size={19} />
          আগের প্রশ্ন
        </Button>
        <Button
          size="lg"
          className="flex-1"
          onClick={() => void goNext()}
          disabled={loadingMore || (index >= items.length - 1 && !nextCursor)}
        >
          {loadingMore ? "আনা হচ্ছে..." : index >= items.length - 1 && nextCursor ? "পরের প্রশ্নগুলো আনো" : "পরের প্রশ্ন"}
          <ArrowRight size={19} />
        </Button>
      </div>
    </main>
  );
}
