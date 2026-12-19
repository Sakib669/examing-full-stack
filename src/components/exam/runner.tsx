"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle,
  Clock,
  GridFour,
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

export function ExamRunner({
  attempt,
  paperId,
}: {
  attempt: StartAttemptResponse;
  paperId: number;
}) {
  const answers = useExamStore((state) => state.answers);
  const toggleAnswer = useExamStore((state) => state.toggleAnswer);
  const setResult = useExamStore((state) => state.setResult);
  const resetAttempt = useExamStore((state) => state.reset);
  const clientDeadline = useExamStore((state) => state.clientDeadline);

  const sections = attempt.sections;
  const totalQuestions = useMemo(
    () => sections.reduce((sum, section) => sum + section.questions.length, 0),
    [sections],
  );
  const allQuestionIds = useMemo(
    () => sections.flatMap((section) => section.questions.map((question) => question.id)),
    [sections],
  );

  // "ALL" renders every selected subject section stacked together; a numeric sectionId filters to that subject.
  const [activeSectionId, setActiveSectionId] = useState<"ALL" | number>("ALL");
  const [now, setNow] = useState(() => Date.now());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingScrollId, setPendingScrollId] = useState<number | null>(null);
  const submittedRef = useRef(false);
  const listTopRef = useRef<HTMLDivElement>(null);

  const remainingMs = Math.max(0, clientDeadline - now);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const answeredCount = allQuestionIds.filter((id) => Boolean(answers[id])).length;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (pendingScrollId === null) return;
    const raf = requestAnimationFrame(() => {
      const target = document.getElementById(`q-${pendingScrollId}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setPendingScrollId(null);
    });
    return () => cancelAnimationFrame(raf);
  }, [pendingScrollId, activeSectionId]);

  async function submit() {
    if (submittedRef.current || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const served = new Set(allQuestionIds);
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

  if (totalQuestions === 0) {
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

  function jumpToQuestion(sectionId: number, questionId: number) {
    setMapOpen(false);
    if (activeSectionId !== "ALL" && activeSectionId !== sectionId) {
      setActiveSectionId(sectionId);
    }
    setPendingScrollId(questionId);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-3 sm:pt-5">
      {/* Sticky header with clock, progress and submit */}
      <header className="sticky top-0 z-20 -mx-4 border-b border-line bg-canvas/95 px-4 pb-2.5 pt-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4 sm:py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-brand">
              {attempt.paper.institution.nameBn}
            </p>
            <h1 className="truncate font-display text-base font-bold leading-snug sm:text-lg">
              {attempt.paper.unitOrGroup} · {toBn(attempt.paper.sessionLabel)}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div
              className={cn(
                "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-sm font-semibold tabular-nums sm:text-base",
                urgent
                  ? "border-danger/30 bg-danger-soft text-danger"
                  : "border-line bg-surface text-ink",
              )}
              aria-live="off"
              aria-label="বাকি সময়"
            >
              <Clock size={17} weight="duotone" />
              {formatClock(remainingSeconds)}
            </div>
            <Button
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => setConfirmOpen(true)}
            >
              <PaperPlaneTilt size={16} weight="duotone" />
              জমা দাও
            </Button>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-brand transition-[width]"
              style={{ width: `${totalQuestions ? (answeredCount / totalQuestions) * 100 : 0}%` }}
            />
          </div>
          <span className="shrink-0 font-mono text-xs font-medium text-muted">
            উত্তর {toBn(answeredCount)}/{toBn(totalQuestions)}
          </span>
        </div>

        {/* Subject filter tabs */}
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
            সব বিষয় ({toBn(answeredCount)}/{toBn(totalQuestions)})
          </button>
          {sections.map((section) => {
            const secAnswered = section.questions.filter((q) => Boolean(answers[q.id])).length;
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
                {section.titleBn} ({toBn(secAnswered)}/{toBn(section.questions.length)})
              </button>
            );
          })}
        </nav>
      </header>

      <div ref={listTopRef} className="scroll-mt-36" />

      {submitError ? (
        <div role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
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

      {/* Full exam sheet grouped clearly by subject section */}
      <div className="mt-4 space-y-6">
        {visibleSections.map((section) => {
          const secAnswered = section.questions.filter((q) => Boolean(answers[q.id])).length;
          const seenPassageIds = new Set<number>();

          return (
            <section
              key={section.id}
              aria-labelledby={`sec-heading-${section.id}`}
              className="space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-soft px-4 py-3">
                <div className="min-w-0">
                  <h2
                    id={`sec-heading-${section.id}`}
                    className="font-display text-base font-bold text-brand-strong sm:text-lg"
                  >
                    {section.titleBn}
                  </h2>
                  <p className="text-xs font-medium text-muted">
                    {toBn(section.questions.length)}টি প্রশ্ন · প্রতিটি {toBn(section.marksPerQuestion)} নম্বর
                    {Number(section.negativeMark) > 0 ? ` · ভুলে -${toBn(section.negativeMark)}` : " · নেগেটিভ নেই"}
                    {section.maxAnswerableCount ? ` · সর্বোচ্চ ${toBn(section.maxAnswerableCount)}টি` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-brand/25 bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-ink">
                  {toBn(secAnswered)}/{toBn(section.questions.length)} উত্তর
                </span>
              </div>

              {section.questions.map((question) => {
                const selectedKey = answers[question.id] ?? null;
                const showPassage = question.passage && !seenPassageIds.has(question.passage.id);
                if (question.passage) seenPassageIds.add(question.passage.id);

                return (
                  <div key={question.id} className="space-y-3">
                    {showPassage && question.passage ? (
                      <div className="rounded-xl border border-line bg-surface-2 p-3.5 text-sm leading-relaxed sm:p-4">
                        {question.passage.titleBn ? (
                          <p className="mb-1 font-display font-bold">{question.passage.titleBn}</p>
                        ) : null}
                        <MathText text={question.passage.contentText} />
                        {question.passage.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={question.passage.imageUrl}
                            alt={question.passage.titleBn ?? "উদ্দীপক"}
                            className="mt-2 max-h-72 w-auto rounded-lg border border-line bg-white p-2"
                          />
                        ) : null}
                      </div>
                    ) : null}

                    <article
                      id={`q-${question.id}`}
                      className="scroll-mt-40 rounded-xl border border-line bg-surface p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-xs font-semibold text-ink">
                          প্রশ্ন {toBn(question.questionNo)}
                        </span>
                        {selectedKey ? (
                          <span className="text-[11px] font-medium text-brand">
                            উত্তর: {selectedKey} (আবার ট্যাপ করলে মুছবে)
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2.5 text-[16px] font-medium leading-relaxed text-ink">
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

                      <div
                        className="mt-3.5 grid gap-2 sm:grid-cols-2"
                        role="radiogroup"
                        aria-label={`${section.titleBn} প্রশ্ন ${toBn(question.questionNo)} এর উত্তর বাছো`}
                      >
                        {question.options.map((option) => {
                          const active = selectedKey === option.key;
                          return (
                            <button
                              key={option.key}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => toggleAnswer(question.id, option.key)}
                              className={cn(
                                "flex min-h-[52px] w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                                active
                                  ? "border-brand bg-brand-soft"
                                  : "border-line bg-surface hover:bg-chip",
                              )}
                            >
                              <span
                                className={cn(
                                  "grid h-7 w-7 shrink-0 place-items-center rounded-full border font-display text-xs font-bold",
                                  active
                                    ? "border-brand bg-brand text-brand-on"
                                    : "border-line bg-surface-2 text-ink",
                                )}
                              >
                                {option.key}
                              </span>
                              <span className="min-w-0 flex-1 text-[15px] leading-relaxed text-ink">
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
                            </button>
                          );
                        })}
                      </div>
                    </article>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      {/* Bottom thumb-zone bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur safe-bottom">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 pb-3 pt-3">
          <Button
            variant="secondary"
            size="lg"
            className="flex-1"
            onClick={() => setMapOpen(true)}
          >
            <GridFour size={19} weight="duotone" />
            প্রশ্ন ম্যাপ ({toBn(answeredCount)}/{toBn(totalQuestions)})
          </Button>
          <Button size="lg" className="flex-1" onClick={() => setConfirmOpen(true)}>
            <PaperPlaneTilt size={19} weight="duotone" />
            পরীক্ষা জমা দাও
          </Button>
        </div>
      </div>

      {/* Section-grouped question map */}
      <Dialog.Root open={mapOpen} onOpenChange={setMapOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
          <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[80dvh] max-w-lg overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-lg sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-lg font-bold">বিষয়ভিত্তিক প্রশ্ন ম্যাপ</Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-muted">
                  যেকোনো নম্বরে ট্যাপ করলে সরাসরি সেই প্রশ্নে নিয়ে যাবে।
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

            <div className="mt-4 space-y-4">
              {sections.map((section) => {
                const secAnswered = section.questions.filter((q) => Boolean(answers[q.id])).length;
                return (
                  <div key={section.id}>
                    <p className="mb-2 flex items-center justify-between text-xs font-semibold text-ink">
                      <span>{section.titleBn}</span>
                      <span className="font-mono text-muted">
                        {toBn(secAnswered)}/{toBn(section.questions.length)}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {section.questions.map((question) => {
                        const isDone = Boolean(answers[question.id]);
                        return (
                          <button
                            key={question.id}
                            type="button"
                            onClick={() => jumpToQuestion(section.id, question.id)}
                            className={cn(
                              "grid h-10 w-10 place-items-center rounded-lg border font-mono text-xs font-semibold transition-colors",
                              isDone
                                ? "border-brand bg-brand text-brand-on"
                                : "border-line bg-surface-2 text-ink hover:bg-chip",
                            )}
                          >
                            {toBn(question.questionNo)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Submit confirmation dialog */}
      <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
          <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-xl border border-line bg-surface p-5 shadow-lg sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-lg font-bold">পরীক্ষা জমা দেবে?</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-muted">
                  {answeredCount === totalQuestions
                    ? "সব প্রশ্নের উত্তর দিয়েছ। জমা দিলে আর পরিবর্তন করা যাবে না।"
                    : `${toBn(totalQuestions - answeredCount)}টি প্রশ্নের উত্তর দাও নি। জমা দিলে সেগুলো ফাঁকা হিসেবে গণ্য হবে।`}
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

            <div className="mt-3 space-y-1 rounded-lg bg-surface-2 p-3 text-xs">
              {sections.map((section) => {
                const secAnswered = section.questions.filter((q) => Boolean(answers[q.id])).length;
                return (
                  <div key={section.id} className="flex items-center justify-between gap-2">
                    <span className="text-muted">{section.titleBn}</span>
                    <span className="font-mono font-semibold text-ink">
                      {toBn(secAnswered)}/{toBn(section.questions.length)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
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
