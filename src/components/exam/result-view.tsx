"use client";

import Link from "next/link";
import {
  ArrowCounterClockwise,
  CheckCircle,
  MinusCircle,
  Question,
  SlidersHorizontal,
  Target,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { MathText } from "@/components/math-text";
import { ReportDialog } from "@/components/report-dialog";
import { SolutionTabs } from "@/components/solution-tabs";
import { buttonVariants } from "@/components/ui/button";
import { formatBnNumber, toBn } from "@/lib/bn";
import { cn } from "@/lib/cn";
import { useExamStore } from "@/lib/exam-store";
import type { SubmitAttemptResponse } from "@/services/exam";

const STATUS_META = {
  correct: { label: "সঠিক", className: "bg-ok-soft text-ok", icon: CheckCircle },
  wrong: { label: "ভুল", className: "bg-danger-soft text-danger", icon: XCircle },
  unanswered: { label: "উত্তর দাও নি", className: "bg-chip text-muted", icon: MinusCircle },
  ignored: { label: "বাদ পড়েছে", className: "bg-warn-soft text-warn", icon: WarningCircle },
} as const;

export function ResultView({ result }: { result: SubmitAttemptResponse }) {
  const reset = useExamStore((state) => state.reset);
  const { summary } = result;
  const passed = summary.passed;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-5 sm:pt-8">
      <header className="rounded-xl border border-line bg-surface p-4 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">ফলাফল</p>
        <h1 className="mt-1 font-display text-2xl font-bold leading-snug tracking-tight">
          {result.paper.unitOrGroup} · {toBn(result.paper.sessionLabel)}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {result.paper.institution.nameBn} · {result.paper.shiftLabel}
        </p>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 rounded-xl bg-surface-2 p-4">
          <div>
            <p className="text-xs font-medium text-muted">নেট নম্বর</p>
            <p className="font-mono text-4xl font-semibold leading-tight text-ink">
              {formatBnNumber(summary.netScore)}
              <span className="ml-1 font-sans text-base font-medium text-muted">
                / {formatBnNumber(summary.totalMcqMarks)}
              </span>
            </p>
            <p className="mt-1 text-xs text-muted">
              শতকরা {formatBnNumber(summary.percentage)}% ·{" "}
              {summary.totalMcqMarks > 0
                ? `${toBn(summary.correct)}টি সঠিক`
                : "নম্বর হিসাব হয়নি"}
            </p>
          </div>
          {passed !== null ? (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold",
                passed ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger",
              )}
            >
              {passed ? <Target size={18} weight="fill" /> : <XCircle size={18} weight="fill" />}
              {passed ? "উত্তীর্ণ" : "অকৃতকার্য"}
            </span>
          ) : null}
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-lg border border-line px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <CheckCircle size={15} className="text-ok" />
              সঠিক
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">{toBn(summary.correct)}</dd>
          </div>
          <div className="rounded-lg border border-line px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <XCircle size={15} className="text-danger" />
              ভুল
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">{toBn(summary.wrong)}</dd>
          </div>
          <div className="rounded-lg border border-line px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <MinusCircle size={15} />
              উত্তর দাও নি
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">{toBn(summary.unanswered)}</dd>
          </div>
          <div className="rounded-lg border border-line px-3 py-2.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted">
              <Question size={15} />
              বাদ পড়েছে
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">{toBn(summary.ignored)}</dd>
          </div>
        </dl>

        <dl className="mt-3 space-y-1 rounded-lg bg-surface-2 px-3.5 py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">প্রশ্ন থেকে পাওয়া নম্বর</dt>
            <dd className="font-mono font-semibold">{formatBnNumber(summary.rawScore)}</dd>
          </div>
          {summary.penalty > 0 ? (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">পরীক্ষার্থীর ধরন অনুযায়ী পেনাল্টি</dt>
              <dd className="font-mono font-semibold text-danger">-{formatBnNumber(summary.penalty)}</dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-line pt-1 font-semibold">
            <dt>নেট নম্বর</dt>
            <dd className="font-mono">{formatBnNumber(summary.netScore)}</dd>
          </div>
        </dl>

        {summary.ignored > 0 ? (
          <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn">
            <WarningCircle size={15} className="mt-0.5 shrink-0" />
            {toBn(summary.ignored)}টি উত্তর সেকশন বা পেপারের নির্ধারিত সংখ্যার বেশি হওয়ায় হিসাব করা হয়নি এবং সেগুলোর জন্য নম্বর কাটা হয়নি।
          </p>
        ) : null}

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <button type="button" onClick={reset} className={buttonVariants({ className: "w-full" })}>
            <ArrowCounterClockwise size={18} />
            আবার পরীক্ষা দাও
          </button>
          <Link
            href={`/practice/${result.paper.id}`}
            className={buttonVariants({ variant: "secondary", className: "w-full" })}
          >
            <SlidersHorizontal size={18} />
            প্র্যাকটিস মোড
          </Link>
          <Link
            href={`/institutions/${result.paper.institution.slug}`}
            className={buttonVariants({ variant: "secondary", className: "w-full" })}
          >
            প্রতিষ্ঠানের পেপার
          </Link>
        </div>
      </header>

      <section className="mt-5">
        <h2 className="mb-2 font-display text-lg font-bold">সেকশনভিত্তিক ফলাফল</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {result.sections.map((section) => (
            <div key={section.sectionId} className="rounded-xl border border-line bg-surface p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-muted">{section.groupTitleBn}</p>
                  <h3 className="truncate font-display text-base font-bold">{section.titleBn}</h3>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 font-mono text-sm font-semibold",
                    section.score > 0 ? "bg-ok-soft text-ok" : section.score < 0 ? "bg-danger-soft text-danger" : "bg-chip text-ink",
                  )}
                >
                  {formatBnNumber(section.score)}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                সঠিক {toBn(section.correct)} · ভুল {toBn(section.wrong)} · ফাঁকা {toBn(section.unanswered)}
                {section.ignored > 0 ? ` · বাদ ${toBn(section.ignored)}` : ""}
                {section.passMark ? ` · পাশ মার্ক ${formatBnNumber(section.passMark)}` : ""}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 font-display text-lg font-bold">প্রশ্ন ও সমাধান</h2>
        <div className="space-y-4">
          {result.sections.flatMap((section) =>
            section.questions.map((question) => {
              const meta = STATUS_META[question.status];
              const StatusIcon = meta.icon;
              return (
                <article key={question.questionId} className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong">
                      {section.titleBn} · প্রশ্ন {toBn(question.questionNo)}
                    </span>
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", meta.className)}>
                      <StatusIcon size={14} weight="fill" />
                      {meta.label}
                      {question.status === "correct"
                        ? ` +${formatBnNumber(question.marksAwarded)}`
                        : question.status === "wrong"
                          ? ` ${formatBnNumber(question.marksAwarded)}`
                          : ""}
                    </span>
                  </div>

                  {question.passage ? (
                    <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3 text-sm leading-relaxed">
                      {question.passage.titleBn ? (
                        <p className="mb-1 font-display font-bold">{question.passage.titleBn}</p>
                      ) : null}
                      <MathText text={question.passage.contentText} />
                    </div>
                  ) : null}

                  <div className="mt-3 text-[15px] font-medium leading-relaxed">
                    <MathText text={question.bodyText} />
                  </div>
                  {question.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={question.imageUrl} alt="" className="mt-2 max-h-64 w-auto rounded-lg border border-line bg-white p-2" />
                  ) : null}

                  <ul className="mt-3 space-y-1.5">
                    {question.options.map((option) => {
                      const isCorrect = option.key === question.correctKey;
                      const isSelected = option.key === question.selectedKey;
                      const selectedWrong = isSelected && !isCorrect;
                      const selectedIgnored = isSelected && question.status === "ignored";
                      return (
                        <li
                          key={option.key}
                          className={cn(
                            "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm",
                            isCorrect && "border-ok/50 bg-ok-soft",
                            selectedWrong && "border-danger/50 bg-danger-soft",
                            selectedIgnored && "border-warn/50 bg-warn-soft",
                            !isCorrect && !selectedWrong && !selectedIgnored && "border-line",
                          )}
                        >
                          <span
                            className={cn(
                              "grid h-7 w-7 shrink-0 place-items-center rounded-full border font-display text-xs font-bold",
                              isCorrect
                                ? "border-ok bg-ok text-white dark:text-[#052e16]"
                                : selectedWrong
                                  ? "border-danger bg-danger text-white"
                                  : selectedIgnored
                                    ? "border-warn bg-warn text-white dark:text-[#2a1c02]"
                                    : "border-line bg-surface-2 text-ink",
                            )}
                          >
                            {option.key}
                          </span>
                          <span className="min-w-0 flex-1 leading-relaxed">
                            <MathText text={option.text} />
                          </span>
                          {isCorrect ? (
                            <span className="shrink-0 text-[11px] font-semibold text-ok">সঠিক উত্তর</span>
                          ) : isSelected ? (
                            <span className="shrink-0 text-[11px] font-semibold text-danger">
                              {question.status === "ignored" ? "তোমার উত্তর (বাদ)" : "তোমার উত্তর"}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-3 border-t border-line pt-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">সমাধান</p>
                      <ReportDialog questionId={question.questionId} />
                    </div>
                    <SolutionTabs solutions={question.solutions} />
                  </div>
                </article>
              );
            }),
          )}
        </div>
      </section>
    </main>
  );
}
