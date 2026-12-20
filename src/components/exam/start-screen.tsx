"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Exam, Info, Warning } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { toBn, formatBnNumber } from "@/lib/bn";
import { useExamStore } from "@/lib/exam-store";
import type { PaperMetaResponse } from "@/services/institutions";
import type { StartAttemptResponse } from "@/services/exam";

const STREAM_LABELS: Record<string, string> = {
  SCIENCE: "বিজ্ঞান",
  HUMANITIES: "মানবিক",
  BUSINESS_STUDIES: "ব্যবসায় শিক্ষা",
  INTERDISCIPLINARY: "আন্তঃবিষয়ক",
};

const CANDIDATE_LABELS: Record<string, string> = {
  FIRST_TIMER: "প্রথমবার পরীক্ষার্থী",
  SECOND_TIMER: "দ্বিতীয়বার পরীক্ষার্থী",
  ADMITTED_SECOND_TIMER: "ভর্তি হওয়া দ্বিতীয়বার পরীক্ষার্থী",
};

const NO_SECOND_TIMER_SLUGS = new Set(["du", "buet", "ruet", "kuet", "cuet", "ckruet", "jnu"]);

type CandidateType = "FIRST_TIMER" | "SECOND_TIMER" | "ADMITTED_SECOND_TIMER";
type Stream = "SCIENCE" | "HUMANITIES" | "BUSINESS_STUDIES" | "INTERDISCIPLINARY";

function defaultSelection(meta: PaperMetaResponse, stream: Stream): number[] {
  const visible = meta.sectionGroups.filter((group) => group.applicantStream === null || group.applicantStream === stream);
  const result: number[] = [];
  for (const group of visible) {
    if (group.ruleType === "MANDATORY") {
      result.push(...group.sections.map((section) => section.id));
    } else {
      const pickCount = group.pickCount ?? 1;
      result.push(...group.sections.slice(0, pickCount).map((section) => section.id));
    }
  }
  return result;
}

export function StartScreen({ meta, paperId }: { meta: PaperMetaResponse; paperId: number }) {
  const setAttempt = useExamStore((state) => state.setAttempt);
  const { paper } = meta;
  const initialStream = (paper.targetGroups[0] ?? "SCIENCE") as Stream;
  const [stream, setStream] = useState<Stream>(initialStream);
  const [candidateType, setCandidateType] = useState<CandidateType>("FIRST_TIMER");
  const [selectedIds, setSelectedIds] = useState<number[]>(() => defaultSelection(meta, initialStream));
  const [starting, setStarting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const visibleGroups = useMemo(
    () => meta.sectionGroups.filter((group) => group.applicantStream === null || group.applicantStream === stream),
    [meta.sectionGroups, stream],
  );

  function changeStream(next: Stream) {
    setStream(next);
    setSelectedIds(defaultSelection(meta, next));
    setErrorMessage(null);
  }

  function toggleSection(groupId: number, sectionId: number, ruleType: string, pickCount: number | null) {
    setErrorMessage(null);
    setSelectedIds((current) => {
      if (ruleType === "MANDATORY") {
        return current;
      }
      const group = visibleGroups.find((item) => item.id === groupId);
      if (!group) return current;
      const groupIds = new Set(group.sections.map((section) => section.id));
      const chosen = current.filter((id) => groupIds.has(id));
      if (chosen.includes(sectionId)) {
        return current.filter((id) => id !== sectionId);
      }
      if (chosen.length >= (pickCount ?? 1)) {
        const oldest = chosen[0];
        return [...current.filter((id) => id !== oldest), sectionId];
      }
      return [...current, sectionId];
    });
  }

  function penaltyFor(type: CandidateType): string {
    if (type === "SECOND_TIMER" && paper.secondTimerPenalty) return paper.secondTimerPenalty;
    if (type === "ADMITTED_SECOND_TIMER" && paper.admittedSecondTimerPenalty) return paper.admittedSecondTimerPenalty;
    if (type === "SECOND_TIMER") return paper.secondTimerPenalty ?? "0";
    return paper.admittedSecondTimerPenalty ?? "0";
  }

  const selectionValid = visibleGroups.every((group) => {
    const chosen = group.sections.filter((section) => selectedIds.includes(section.id)).length;
    if (group.ruleType === "MANDATORY") return chosen === group.sections.length;
    return chosen === (group.pickCount ?? 1);
  });

  const selectedQuestions = visibleGroups.reduce(
    (sum, group) =>
      sum +
      group.sections
        .filter((section) => selectedIds.includes(section.id))
        .reduce((inner, section) => inner + section.questionCount, 0),
    0,
  );

  async function start() {
    if (!selectionValid || starting) return;
    setStarting(true);
    setErrorMessage(null);
    try {
      const response = await fetch(`/api/v1/papers/${paperId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantStream: stream,
          candidateType,
          selectedSectionIds: selectedIds,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as
        | StartAttemptResponse
        | { error?: { message?: string } };
      if (!response.ok || !("sections" in payload)) {
        const message = "error" in payload ? payload.error?.message ?? "পরীক্ষা শুরু করা যায়নি" : "পরীক্ষা শুরু করা যায়নি";
        throw new Error(message);
      }
      setAttempt(paperId, payload);
      toast.success("পরীক্ষা শুরু হয়েছে। শুভকামনা!");
    } catch (error) {
      const message = error instanceof Error ? error.message : "পরীক্ষা শুরু করা যায়নি";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setStarting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-5 sm:pt-8">
      <Link
        href={`/institutions/${paper.institution.slug}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft size={17} />
        {paper.institution.nameBn}
      </Link>

      <header className="mt-2 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand">পরীক্ষা মোড</p>
        <h1 className="mt-1 font-display text-2xl font-bold leading-snug tracking-tight">
          {paper.unitOrGroup} · {toBn(paper.sessionLabel)}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {paper.institution.nameBn} · {paper.shiftLabel}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg bg-surface-2 px-3 py-2">
            <dt className="flex items-center gap-1 text-muted">
              <Clock size={14} /> সময়
            </dt>
            <dd className="mt-0.5 font-mono text-sm font-semibold">{toBn(paper.mcqDurationMinutes)} মিনিট</dd>
          </div>
          <div className="rounded-lg bg-surface-2 px-3 py-2">
            <dt className="text-muted">উত্তরযোগ্য প্রশ্ন</dt>
            <dd className="mt-0.5 font-mono text-sm font-semibold">{toBn(paper.maxAnswerableQuestions)}</dd>
          </div>
          <div className="rounded-lg bg-surface-2 px-3 py-2">
            <dt className="text-muted">মোট নম্বর</dt>
            <dd className="mt-0.5 font-mono text-sm font-semibold">{formatBnNumber(paper.totalMcqMarks)}</dd>
          </div>
          <div className="rounded-lg bg-surface-2 px-3 py-2">
            <dt className="text-muted">পাশ মার্ক</dt>
            <dd className="mt-0.5 font-mono text-sm font-semibold">
              {paper.overallPassMark ? formatBnNumber(paper.overallPassMark) : "নেই"}
            </dd>
          </div>
        </dl>
        {paper.sourceNoteBn || paper.hasWrittenPartSkipped ? (
          <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn">
            <Warning size={15} className="mt-0.5 shrink-0" />
            <span>
              {paper.hasWrittenPartSkipped ? "লিখিত অংশ বাদ দিয়ে শুধু এমসিকিউ অংশ দেওয়া হয়েছে। " : ""}
              {paper.sourceNoteBn ?? ""}
            </span>
          </p>
        ) : null}
      </header>

      <section className="mt-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold">পরীক্ষার নিয়ম</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-muted">
          <li className="flex items-start gap-2">
            <Info size={16} className="mt-1 shrink-0 text-brand" />
            সময় শেষ হলে উত্তর স্বয়ংক্রিয়ভাবে জমা হয়ে যাবে। শেষ ১৫ সেকেন্ড অতিরিক্ত সময় হিসেবে ধরা থাকে।
          </li>
          <li className="flex items-start gap-2">
            <Info size={16} className="mt-1 shrink-0 text-brand" />
            সেকশনের নির্ধারিত সংখ্যার বেশি উত্তর দিলে অতিরিক্ত উত্তরগুলো হিসাব হবে না, নেগেটিভ মার্কও কাটবে না।
          </li>
          <li className="flex items-start gap-2">
            <Info size={16} className="mt-1 shrink-0 text-brand" />
            ভুল উত্তরের জন্য নেগেটিভ মার্কিং প্রযোজ্য। পরীক্ষা শুরুর পর উত্তর এই ব্রাউজারেই সংরক্ষিত থাকবে।
          </li>
        </ul>
      </section>

      {paper.targetGroups.length > 1 ? (
        <section className="mt-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold">তোমার গ্রুপ</h2>
          <p className="text-sm text-muted">যে গ্রুপে ভর্তি পরীক্ষা দিচ্ছ, সেটি বাছো।</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {(paper.targetGroups as Stream[]).map((group) => {
              const active = stream === group;
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => changeStream(group)}
                  aria-pressed={active}
                  className={`min-h-12 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                    active
                      ? "border-brand bg-brand-soft text-brand-strong"
                      : "border-line bg-surface text-ink hover:bg-chip"
                  }`}
                >
                  {STREAM_LABELS[group] ?? group}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="mt-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold">পরীক্ষার্থীর ধরন</h2>
        {NO_SECOND_TIMER_SLUGS.has(paper.institution.slug) ? (
          <p className="mt-1.5 rounded-lg border border-line bg-surface-2 px-3.5 py-2.5 text-sm text-muted">
            এই বিশ্ববিদ্যালয়ে <strong className="font-semibold text-ink">দ্বিতীয়বার পরীক্ষা দেওয়ার সুযোগ নেই</strong> — শুধু প্রথমবার পরীক্ষার্থী হিসেবে পরীক্ষা দেওয়া যাবে।
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">
              চিকিৎসা বা নির্দিষ্ট কিছু ভর্তি পরীক্ষায় দ্বিতীয়বার পরীক্ষার্থীদের জন্য আলাদা নম্বর কাটা যায়।
            </p>
            <div className="mt-3 space-y-2">
              {(Object.keys(CANDIDATE_LABELS) as CandidateType[]).map((type) => {
                const active = candidateType === type;
                const penalty = Number(penaltyFor(type));
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCandidateType(type)}
                    aria-pressed={active}
                    className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-left transition-colors ${
                      active ? "border-brand bg-brand-soft" : "border-line bg-surface hover:bg-chip"
                    }`}
                  >
                    <span>
                      <span className={`block text-sm font-semibold ${active ? "text-brand-strong" : "text-ink"}`}>
                        {CANDIDATE_LABELS[type]}
                      </span>
                      <span className="block text-xs text-muted">
                        {type === "FIRST_TIMER"
                          ? "কোনো অতিরিক্ত পেনাল্টি নেই"
                          : penalty > 0
                            ? `${formatBnNumber(penalty)} নম্বর কাটা যাবে`
                            : "এই পেপারে আলাদা পেনাল্টি নেই"}
                      </span>
                    </span>
                    {active ? <Check size={20} weight="bold" className="shrink-0 text-brand" /> : null}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      <section className="mt-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-display text-lg font-bold">বিষয় ও সেকশন বাছো</h2>
        <p className="text-sm text-muted">
          আবশ্যক সেকশন সবগুলো দিতে হবে; ঐচ্ছিক গ্রুপ থেকে নির্দিষ্ট সংখ্যক সেকশন বাছতে হবে।
        </p>

        {visibleGroups.length === 0 ? (
          <p className="mt-3 rounded-lg bg-warn-soft p-3 text-sm text-warn">
            এই গ্রুপের জন্য কোনো সেকশন নেই। অন্য গ্রুপ বাছো।
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {visibleGroups.map((group) => {
              const pickCount = group.pickCount ?? 1;
              const chosenCount = group.sections.filter((section) => selectedIds.includes(section.id)).length;
              return (
                <div key={group.id}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                    <h3 className="font-display text-base font-bold">{group.titleBn}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        group.ruleType === "MANDATORY" || chosenCount === pickCount
                          ? "bg-brand-soft text-brand-strong"
                          : "bg-warn-soft text-warn"
                      }`}
                    >
                      {group.ruleType === "MANDATORY"
                        ? `সবগুলো আবশ্যক (${toBn(chosenCount)}/${toBn(group.sections.length)})`
                        : `যেকোনো ${toBn(pickCount)}টি বাছো (${toBn(chosenCount)}/${toBn(pickCount)})`}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {group.sections.map((section) => {
                      const active = selectedIds.includes(section.id);
                      const locked = group.ruleType === "MANDATORY";
                      return (
                        <button
                          key={section.id}
                          type="button"
                          aria-pressed={active}
                          disabled={locked}
                          onClick={() => toggleSection(group.id, section.id, group.ruleType, group.pickCount)}
                          className={`flex min-h-[60px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? "border-brand bg-brand-soft"
                              : "border-line bg-surface hover:bg-chip"
                          } ${locked ? "cursor-default" : ""}`}
                        >
                          <span className="min-w-0">
                            <span className={`block truncate text-sm font-semibold ${active ? "text-brand-strong" : "text-ink"}`}>
                              {section.titleBn}
                            </span>
                            <span className="block text-xs text-muted">
                              {toBn(section.questionCount)}টি প্রশ্ন · প্রতি প্রশ্ন {formatBnNumber(section.marksPerQuestion)}
                              {Number(section.negativeMark) > 0
                                ? ` · ভুলে -${formatBnNumber(section.negativeMark)}`
                                : " · নেগেটিভ নেই"}
                              {section.maxAnswerableCount
                                ? ` · সর্বোচ্চ ${toBn(section.maxAnswerableCount)}টি উত্তর`
                                : ""}
                            </span>
                          </span>
                          <span
                            className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border ${
                              active ? "border-brand bg-brand text-brand-on" : "border-line bg-surface text-transparent"
                            }`}
                          >
                            <Check size={15} weight="bold" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {errorMessage ? (
        <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {errorMessage}
        </p>
      ) : null}

      <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-line bg-canvas/95 px-4 pb-3 pt-3 backdrop-blur safe-bottom">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1 text-xs leading-snug text-muted">
            <span className="block font-mono text-sm font-semibold text-ink">
              {toBn(selectedQuestions)}টি প্রশ্ন পরিবেশিত হবে
            </span>
            <span>সময় {toBn(paper.mcqDurationMinutes)} মিনিট</span>
          </div>
          <Button size="lg" onClick={start} disabled={!selectionValid || starting || selectedQuestions === 0} className="min-w-40">
            <Exam size={20} weight="duotone" />
            {starting ? "শুরু হচ্ছে..." : "পরীক্ষা শুরু করো"}
          </Button>
        </div>
      </div>
    </main>
  );
}
