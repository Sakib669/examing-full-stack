import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Exam,
  ListChecks,
  SealCheck,
  SlidersHorizontal,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/logo-mark";
import { buttonVariants } from "@/components/ui/button";
import { formatBnNumber, toBn } from "@/lib/bn";
import { getInstitutionTimeline } from "@/services/institutions";

export const dynamic = "force-dynamic";

export default async function InstitutionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const timeline = await getInstitutionTimeline(slug, { limit: 50 });
  if (!timeline) {
    notFound();
  }

  const { institution, memberships, papers, total } = timeline;
  const categoryLabel = institution.category === "HSC" ? "এইচএসসি বোর্ড" : "ভর্তি পরীক্ষা";

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-6 pt-5 sm:pt-8">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-muted hover:text-ink"
      >
        <ArrowLeft size={17} />
        সব প্রতিষ্ঠান
      </Link>

      <header className="mt-2 flex items-start gap-3.5 rounded-xl border border-line bg-surface p-4 sm:p-6">
        <LogoMark
          logoUrl={institution.logoUrl}
          shortCode={institution.shortCode}
          nameBn={institution.nameBn}
          size="lg"
        />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">{categoryLabel}</p>
          <h1 className="font-display text-xl font-bold leading-snug tracking-tight sm:text-2xl">
            {institution.nameBn}
          </h1>
          <p className="text-sm text-muted">{institution.nameEn}</p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-chip px-2.5 py-1 text-xs font-medium text-muted">
            <ListChecks size={14} />
            মোট {toBn(total)}টি পেপার
          </p>
        </div>
      </header>

      {memberships.length > 0 ? (
        <div className="mt-3 rounded-xl border border-line bg-brand-soft/60 p-3.5 text-sm text-ink">
          <p className="font-semibold">সমন্বিত ভর্তি পরীক্ষার ইতিহাস</p>
          <ul className="mt-1.5 space-y-1 text-muted">
            {memberships.map((membership) => (
              <li key={`${membership.clusterSlug}-${membership.fromSession}`}>
                <span className="font-medium text-ink">{membership.clusterNameBn}</span> — {toBn(membership.fromSession)}{" "}
                থেকে {membership.toSession ? toBn(membership.toSession) : "বর্তমান"} পর্যন্ত। এই সময়ের ক্লাস্টার পেপারগুলো নিচের টাইমলাইনে যুক্ত হয়েছে।
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Timeline */}
      <section className="mt-6">
        <h2 className="mb-3 font-display text-lg font-bold">পেপার টাইমলাইন</h2>
        {papers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center">
            <p className="font-display text-base font-semibold">এখনো কোনো পেপার প্রকাশিত হয়নি</p>
            <p className="mt-1 text-sm text-muted">
              এই প্রতিষ্ঠানের বিগত বছরের প্রশ্ন যোগ হলে এখানেই টাইমলাইন আকারে দেখা যাবে।
            </p>
            <Link href="/" className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
              অন্য প্রতিষ্ঠান দেখো
            </Link>
          </div>
        ) : (
          <ol className="relative space-y-3 border-l-2 border-line pl-4 sm:pl-5">
            {papers.map((paper) => (
              <li key={paper.id} className="relative">
                <span className="absolute -left-[25px] top-5 h-3 w-3 rounded-full border-2 border-canvas bg-brand sm:-left-[27px]" />
                <article className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-brand-soft px-2.5 py-1 font-mono text-xs font-semibold text-brand-strong">
                      {toBn(paper.sessionLabel)}
                    </span>
                    <span className="rounded-full bg-chip px-2.5 py-1 text-xs font-medium text-muted">
                      {paper.shiftLabel}
                    </span>
                    {paper.viaCluster ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-medium text-warn">
                        <SealCheck size={13} />
                        {paper.viaCluster.nameBn}
                      </span>
                    ) : null}
                    {paper.sourceNoteBn?.includes("আংশিক") ? (
                      <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-medium text-warn">
                        আংশিক সেট
                      </span>
                    ) : null}
                  </div>

                  <h3 className="mt-2.5 font-display text-lg font-bold leading-snug">
                    {paper.unitOrGroup}
                    <span className="text-muted"> · {paper.institution.nameBn}</span>
                  </h3>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg bg-surface-2 px-3 py-2">
                      <dt className="flex items-center gap-1 text-muted">
                        <ListChecks size={14} />
                        প্রশ্ন
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-ink">
                        {toBn(paper.maxAnswerableQuestions)}
                        {paper.totalPrintedQuestions !== paper.maxAnswerableQuestions
                          ? ` / ${toBn(paper.totalPrintedQuestions)}`
                          : ""}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-surface-2 px-3 py-2">
                      <dt className="flex items-center gap-1 text-muted">
                        <Clock size={14} />
                        সময়
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-ink">
                        {toBn(paper.mcqDurationMinutes)} মিনিট
                      </dd>
                    </div>
                    <div className="rounded-lg bg-surface-2 px-3 py-2">
                      <dt className="text-muted">মোট নম্বর</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-ink">
                        {formatBnNumber(paper.totalMcqMarks)}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-surface-2 px-3 py-2">
                      <dt className="text-muted">পাশ মার্ক</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-ink">
                        {paper.overallPassMark ? formatBnNumber(paper.overallPassMark) : "নেই"}
                      </dd>
                    </div>
                  </dl>

                  {(paper.hasWrittenPartSkipped || paper.sourceNoteBn) && (
                    <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                      <Warning size={15} className="mt-0.5 shrink-0 text-warn" />
                      <span>
                        {paper.hasWrittenPartSkipped ? "লিখিত অংশ বাদ দিয়ে শুধু এমসিকিউ অংশ। " : ""}
                        {paper.sourceNoteBn ?? ""}
                      </span>
                    </p>
                  )}

                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <Link
                      href={`/exam/${paper.id}`}
                      className={buttonVariants({ className: "w-full" })}
                    >
                      <Exam size={18} weight="duotone" />
                      পরীক্ষা মোড
                      <ArrowRight size={16} />
                    </Link>
                    <Link
                      href={`/practice/${paper.id}`}
                      className={buttonVariants({ variant: "secondary", className: "w-full" })}
                    >
                      <SlidersHorizontal size={18} weight="duotone" />
                      প্র্যাকটিস মোড
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
