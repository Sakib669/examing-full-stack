"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ExamRunner } from "@/components/exam/runner";
import { ResultView } from "@/components/exam/result-view";
import { StartScreen } from "@/components/exam/start-screen";
import { useExamStore } from "@/lib/exam-store";
import { buttonVariants } from "@/components/ui/button";
import type { PaperMetaResponse } from "@/services/institutions";

export default function ExamPage() {
  const params = useParams<{ paperId: string }>();
  const paperId = Number(params.paperId);
  const validId = Number.isInteger(paperId) && paperId > 0;

  const [meta, setMeta] = useState<PaperMetaResponse | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const storedPaperId = useExamStore((state) => state.paperId);
  const attempt = useExamStore((state) => state.attempt);
  const result = useExamStore((state) => state.result);
  const reset = useExamStore((state) => state.reset);

  useEffect(() => {
    if (useExamStore.persist.hasHydrated()) {
      setHydrated(true);
    }
    const unsubscribe = useExamStore.persist.onFinishHydration(() => setHydrated(true));
    void useExamStore.persist.rehydrate();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    setMetaError(null);
    fetch(`/api/v1/papers/${paperId}`)
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as
          | PaperMetaResponse
          | { error?: { message?: string } };
        if (!response.ok || !("paper" in payload)) {
          throw new Error("error" in payload ? payload.error?.message ?? "পেপার পাওয়া যায়নি" : "পেপার পাওয়া যায়নি");
        }
        if (!cancelled) setMeta(payload);
      })
      .catch((error: unknown) => {
        if (!cancelled) setMetaError(error instanceof Error ? error.message : "পেপার পাওয়া যায়নি");
      });
    return () => {
      cancelled = true;
    };
  }, [paperId, validId]);

  if (!validId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="rounded-xl border border-line bg-surface p-5 text-sm">পেপার আইডি ঠিক নেই।</p>
        <Link href="/" className={buttonVariants({ variant: "secondary", className: "mt-3" })}>
          হোমে যাও
        </Link>
      </main>
    );
  }

  if (!hydrated) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="h-40 animate-pulse rounded-xl border border-line bg-surface" />
      </main>
    );
  }

  if (storedPaperId === paperId && result) {
    return <ResultView result={result} />;
  }

  if (storedPaperId === paperId && attempt) {
    return <ExamRunner key={attempt.attempt.startedAt} attempt={attempt} paperId={paperId} />;
  }

  if (metaError) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger-soft p-5 text-sm text-danger">
          {metaError}
        </p>
        <div className="mt-3 flex gap-2">
          <Link href="/" className={buttonVariants({ variant: "secondary" })}>
            হোমে যাও
          </Link>
          <button type="button" onClick={reset} className={buttonVariants({ variant: "ghost" })}>
            স্থানীয় অবস্থা মুছো
          </button>
        </div>
      </main>
    );
  }

  if (!meta) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <div className="h-56 animate-pulse rounded-xl border border-line bg-surface" />
        <div className="mt-4 h-32 animate-pulse rounded-xl border border-line bg-surface" />
      </main>
    );
  }

  return <StartScreen meta={meta} paperId={paperId} />;
}
