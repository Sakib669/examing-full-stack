"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  PaperPlaneTilt,
  Warning,
  X,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { MathText } from "@/components/math-text";
import { Button } from "@/components/ui/button";
import { formatClock, toBn } from "@/lib/bn";
import { cn } from "@/lib/cn";
import { useExamStore } from "@/lib/exam-store";
import type { StartAttemptResponse, SubmitAttemptResponse } from "@/services/exam";

type RunnerQuestion = StartAttemptResponse["sections"][number]["questions"][number] & {
  sectionId: number;
  sectionTitleBn: string;
  marksPerQuestion: string;
  negativeMark: string;
};

export function ExamRunner({
  attempt,
  paperId,
}: {
  attempt: StartAttemptResponse;
  paperId: number;
}) {
  const answers = useExamStore((state) => state.answers);
  const setAnswer = useExamStore((state) => state.setAnswer);
  const setResult = useExamStore((state) => state.setResult);
  const resetAttempt = useExamStore((state) => state.reset);
  const clientDeadline = useExamStore((state) => state.clientDeadline);

  const questions = useMemo<RunnerQuestion[]>(
    () =>
      attempt.sections.flatMap((section) =>
        section.questions.map((question) => ({
          ...question,
          sectionId: section.id,
          sectionTitleBn: section.titleBn,
          marksPerQuestion: section.marksPerQuestion,
          negativeMark: section.negativeMark,
        })),
      ),
    [attempt],
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittedRef = useRef(false);

  const remainingMs = Math.max(0, clientDeadline - now);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const current = questions[currentIndex];
  const answeredCount = questions.filter((question) => Boolean(answers[question.id])).length;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  async function submit() {
    if (submittedRef.current || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const served = new Set(questions.map((question) => question.id));
      const payloadAnswers = Object.entries(answers)
        .filter(([questionId]) => served.has(Number(questionId)))
        .map(([questionId, selectedKey]) => ({ questionId: Number(questionId), selectedKey }));

      const response = await fetch(`/api/v1/papers/${paperId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: attempt.attempt.token, answers: payloadAnswers }),
      });
      const payload = (await response.json().catch(() => ({}))) as
        | SubmitAttemptResponse
        | { error?: { code?: string; message?: string } };
      if (!response.ok || !("summary" in payload)) {
        const message =
          "error" in payload ? payload.error?.message ?? "উত্তর জমা দেওয়া যায়নি" : "উত্তর জমা দেওয়া যায়নি";
        if (response.status === 409) {
          submittedRef.current = true;
        }
        throw new Error(message);
      }
      submittedRef.current = true;
      setConfirmOpen(false);
      setResult(payload);
      toast.success("পরীক্ষা জমা হয়েছে");
    } catch (error) {
      const message = error instanceof Error ? error.message : "উত্তর জমা দেওয়া যায়নি";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (remainingMs <= 0 && !submittedRef.current && !submitting) {
      void submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingMs <= 0]);

  if (!current) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="rounded-xl border border-line bg-surface p-5 text-sm">
          এই পরীক্ষায় কোনো প্রশ্ন নেই।{" "}
          <button type="button" className="font-semibold text-brand underline" onClick={() => useExamStore.getState().reset()}>
            ফিরে যাও
          </button>
        </p>
      </main>
    );
  }

  const urgent = remainingSeconds <= 300;
  const selectedKey = answers[current.id] ?? null;
  const displayedNo = currentIndex + 1;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4 sm:pt-6">
      <header className="rounded-xl border border-line bg-surface p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand">
              {attempt.paper.institution.nameBn}
            </p>
            <h1 className="truncate font-display text-lg font-bold leading-snug">
              {attempt.paper.unitOrGroup} · {toBn(attempt.paper.sessionLabel)}
            </h1>
          </div>
          <div
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-base font-semibold tabular-nums",
              urgent
                ? "border-danger/30 bg-danger-soft text-danger"
                : "border-line bg-surface-2 text-ink",
            )}
            aria-live="off"
            aria-label="বাকি সময়"
          >
            <Clock size={18} weight="duotone" />
            {formatClock(remainingSeconds)}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-brand transition-[width]"
              style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
            />
          </div>
          <span className="shrink-0 text-xs font-medium text-muted">
            উত্তর {toBn(answeredCount)}/{toBn(questions.length)}
          </span>
        </div>
      </header>

      {/* Question palette */}
      <nav aria-label="প্রশ্ন তালিকা" className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
        {questions.map((question, index) => {
          const answered = Boolean(answers[question.id]);
          const active = index === currentIndex;
          return (
            <button
              key={question.id}
              type="button"
              onClick={() => setCurrentIndex(index)}
              aria-label={`প্রশ্ন ${toBn(index + 1)}${answered ? ", উত্তর দেওয়া হয়েছে" : ""}`}
              aria-current={active ? "true" : undefined}
              className={cn(
                "grid h-11 w-11 shrink-0 place-items-center rounded-lg border font-mono text-sm font-semibold transition-colors",
                answered
                  ? "border-brand bg-brand text-brand-on"
                  : "border-line bg-surface text-ink hover:bg-chip",
                active && "ring-2 ring-brand ring-offset-2 ring-offset-canvas",
              )}
            >
              {toBn(index + 1)}
            </button>
          );
        })}
      </nav>

      {/* Question card */}
      <article className="mt-2 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong">
            {current.sectionTitleBn}
          </span>
          <span className="text-xs font-medium text-muted">
            প্রশ্ন {toBn(displayedNo)} / {toBn(questions.length)} ·{" "}
            {toBn(current.marksPerQuestion)} নম্বর
            {Number(current.negativeMark) > 0 ? ` · ভুলে -${toBn(current.negativeMark)}` : ""}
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
              <img
                src={current.passage.imageUrl}
                alt={current.passage.titleBn ?? "উদ্দীপক"}
                className="mt-2 max-h-72 w-auto rounded-lg border border-line bg-white p-2"
              />
            ) : null}
          </div>
        ) : null}

        <div className="mt-3 text-[16px] font-medium leading-relaxed text-ink">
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
            const active = selectedKey === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setAnswer(current.id, option.key)}
                className={cn(
                  "flex min-h-[54px] w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors",
                  active
                    ? "border-brand bg-brand-soft"
                    : "border-line bg-surface hover:bg-chip",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-full border font-display text-sm font-bold",
                    active
                      ? "border-brand bg-brand text-brand-on"
                      : "border-line bg-surface-2 text-ink",
                  )}
                >
                  {option.key}
                </span>
                <span className="min-w-0 flex-1 text-[15px] leading-relaxed text-ink">
                  <MathText text={option.text} />
                </span>
                {option.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={option.imageUrl} alt="" className="h-12 w-12 rounded-md border border-line bg-white object-contain p-1" />
                ) : null}
              </button>
            );
          })}
        </div>

        {submitError ? (
          <div role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger">
            <p className="flex items-start gap-1.5">
              <Warning size={17} className="mt-0.5 shrink-0" />
              {submitError}
            </p>
            <button
              type="button"
              onClick={resetAttempt}
              className="mt-2 rounded-lg border border-danger/40 bg-surface px-3 py-1.5 text-xs font-semibold text-ink"
            >
              নতুন করে শুরু করো
            </button>
          </div>
        ) : null}
      </article>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur safe-bottom">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 pb-3 pt-3">
          <Button
            variant="secondary"
            size="lg"
            className="px-3"
            onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))}
            disabled={currentIndex === 0}
            aria-label="আগের প্রশ্ন"
          >
            <ArrowLeft size={20} />
            <span className="hidden sm:inline">আগের</span>
          </Button>
          {currentIndex < questions.length - 1 ? (
            <Button
              size="lg"
              className="flex-1"
              onClick={() => setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))}
            >
              পরের প্রশ্ন
              <ArrowRight size={20} />
            </Button>
          ) : (
            <Button size="lg" className="flex-1" onClick={() => setConfirmOpen(true)}>
              <PaperPlaneTilt size={20} weight="duotone" />
              জমা দাও
            </Button>
          )}
          {currentIndex < questions.length - 1 ? (
            <Button variant="soft" size="lg" onClick={() => setConfirmOpen(true)} aria-label="পরীক্ষা জমা দাও">
              <PaperPlaneTilt size={20} />
              <span className="hidden sm:inline">জমা</span>
            </Button>
          ) : null}
        </div>
      </div>

      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
          <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-xl border border-line bg-surface p-5 shadow-lg sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-lg font-bold">পরীক্ষা জমা দেবে?</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted">
                  {answeredCount === questions.length
                    ? "সব প্রশ্নের উত্তর দিয়েছ। জমা দিলে আর পরিবর্তন করা যাবে না।"
                    : `${toBn(questions.length - answeredCount)}টি প্রশ্নের উত্তর দাও নি। জমা দিলে সেগুলো ফাঁকা হিসেবে গণ্য হবে।`}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="বন্ধ করো"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-chip hover:text-ink"
                >
                  <X size={20} />
                </button>
              </Dialog.Close>
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
              <CheckCircle size={16} className="text-brand" />
              বাকি সময়: <span className="font-mono font-semibold text-ink">{formatClock(remainingSeconds)}</span>
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirmOpen(false)}>
                আরেকটু দেখি
              </Button>
              <Button className="flex-1" onClick={() => void submit()} disabled={submitting}>
                {submitting ? "জমা হচ্ছে..." : "হ্যাঁ, জমা দাও"}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}
