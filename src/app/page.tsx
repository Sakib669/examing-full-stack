import Link from "next/link";
import { headers } from "next/headers";
import {
  ArrowRight,
  Books,
  CheckCircle,
  Clock,
  Exam,
  SlidersHorizontal,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/logo-mark";
import { buttonVariants } from "@/components/ui/button";
import { formatBnNumber, toBn } from "@/lib/bn";
import { recordVisitAndReadDailyStats } from "@/services/stats";
import { listInstitutionCards, type InstitutionCard } from "@/services/institutions";

export const dynamic = "force-dynamic";

function InstitutionGrid({ items }: { items: InstitutionCard[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <Link
          key={item.id}
          href={`/institutions/${item.slug}`}
          className="group flex min-h-[84px] items-center gap-3 rounded-xl border border-line bg-surface p-3.5 transition-colors hover:border-brand/50 hover:bg-brand-soft/40"
        >
          <LogoMark logoUrl={item.logoUrl} shortCode={item.shortCode} nameBn={item.nameBn} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-[15px] font-semibold leading-snug text-ink">
              {item.nameBn}
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted">{item.nameEn}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
              <span className="rounded-full bg-chip px-2 py-0.5 text-muted">
                {item.paperCount > 0 ? `${toBn(item.paperCount)}টি পেপার` : "শীঘ্রই আসছে"}
              </span>
              {item.lastSession ? (
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-brand-strong">
                  {toBn(item.lastSession)}
                </span>
              ) : null}
            </span>
          </span>
          <ArrowRight
            size={18}
            className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand"
          />
        </Link>
      ))}
    </div>
  );
}

export default async function HomePage() {
  const headerList = await headers();
  const ip =
    headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    "local";

  let stats: { uniqueVisitors: number; examsCompleted: number } | null = null;
  try {
    stats = await recordVisitAndReadDailyStats(ip);
  } catch {
    stats = null;
  }

  const [admissionInstitutions, hscInstitutions] = await Promise.all([
    listInstitutionCards("ADMISSION"),
    listInstitutionCards("HSC"),
  ]);
  const totalPapers =
    admissionInstitutions.reduce((sum, item) => sum + item.paperCount, 0) +
    hscInstitutions.reduce((sum, item) => sum + item.paperCount, 0);
  const universitiesWithPapers = admissionInstitutions.filter((item) => item.paperCount > 0).length;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-6 pt-6 sm:pt-10">
      {/* Hero */}
      <section className="rounded-xl border border-line bg-surface p-5 sm:p-8">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
          <CheckCircle size={14} weight="fill" />
          ভর্তি ও এইচএসসি ২০১৫–২০২৬
        </p>
        <h1 className="mt-3 max-w-2xl font-display text-[28px] font-bold leading-tight tracking-tight sm:text-4xl">
          বিগত বছরের প্রশ্নে প্রস্তুতি, <span className="text-brand">একদম ফ্রি</span>
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
          বিশ্ববিদ্যালয় ভর্তি ও এইচএসসি বোর্ড পরীক্ষার এমসিকিউ প্রশ্ন। লগইন করতে হবে না, বিজ্ঞাপন নেই, স্ট্রিক রাখার চাপ নেই।
          সময় ধরে পরীক্ষা দাও, আবার ইচ্ছেমতো প্র্যাকটিস করো — সাথে সাথে উত্তর ও সমাধান।
        </p>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <a href="#admission" className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
            <Exam size={20} weight="duotone" />
            ভর্তি পরীক্ষার পেপার
          </a>
          <a
            href="#hsc"
            className={buttonVariants({ variant: "secondary", size: "lg", className: "w-full sm:w-auto" })}
          >
            <Books size={20} weight="duotone" />
            এইচএসসি বোর্ড পেপার
          </a>
        </div>

        <dl className="mt-6 grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-surface-2/60">
          <div className="px-3 py-3">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted sm:text-xs">
              <UsersThree size={15} />
              আজকের দর্শনার্থী
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">
              {stats ? toBn(stats.uniqueVisitors.toLocaleString("en-US")) : "—"}
            </dd>
          </div>
          <div className="px-3 py-3">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted sm:text-xs">
              <CheckCircle size={15} />
              আজকের পরীক্ষা
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">
              {stats ? toBn(stats.examsCompleted.toLocaleString("en-US")) : "—"}
            </dd>
          </div>
          <div className="px-3 py-3">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted sm:text-xs">
              <Books size={15} />
              প্রকাশিত পেপার
            </dt>
            <dd className="mt-0.5 font-mono text-xl font-semibold text-ink">{toBn(totalPapers)}</dd>
          </div>
        </dl>
      </section>

      {/* Modes */}
      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-soft text-brand-strong">
              <Clock size={22} weight="duotone" />
            </span>
            <h2 className="font-display text-lg font-bold">পরীক্ষা মোড</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            আসল পরীক্ষার মতো সময়, নেগেটিভ মার্কিং ও সেকশন নিয়ম মেনে পরীক্ষা দাও। শেষে পাবে নম্বর, পাস-ফেল ও প্রতিটি প্রশ্নের সমাধান।
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-soft text-brand-strong">
              <SlidersHorizontal size={22} weight="duotone" />
            </span>
            <h2 className="font-display text-lg font-bold">প্র্যাকটিস মোড</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            সময়ের চাপ ছাড়া প্রশ্নে প্রশ্নে এগোও। উত্তর দিলেই সাথে সাথে সঠিক উত্তর আর মূল পদ্ধতি, শর্টকাট ট্রিকসহ সমাধান দেখতে পাবে।
          </p>
        </div>
      </section>

      {/* Admission */}
      <section id="admission" className="mt-10 scroll-mt-20">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">ভর্তি পরীক্ষা</p>
            <h2 className="font-display text-2xl font-bold tracking-tight">বিশ্ববিদ্যালয় ও মেডিকেল</h2>
            <p className="mt-1 text-sm text-muted">
              {toBn(admissionInstitutions.length)}টি প্রতিষ্ঠান, {toBn(universitiesWithPapers)}টিতে এখনই পেপার আছে। ক্লাস্টারভুক্ত বিশ্ববিদ্যালয়ের টাইমলাইনে ক্লাস্টারের পেপারও দেখা যায়।
            </p>
          </div>
        </div>
        <InstitutionGrid items={admissionInstitutions} />
      </section>

      {/* HSC */}
      <section id="hsc" className="mt-12 scroll-mt-20">
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">এইচএসসি</p>
          <h2 className="font-display text-2xl font-bold tracking-tight">শিক্ষা বোর্ড</h2>
          <p className="mt-1 text-sm text-muted">
            বোর্ডভিত্তিক বিগত বছরের এমসিকিউ প্রশ্ন। কোভিড বছরের মতো অতিরিক্ত প্রশ্ন বাদ দেওয়ার নিয়মও হিসাব করা থাকে।
          </p>
        </div>
        <InstitutionGrid items={hscInstitutions} />
      </section>

      <section className="mt-12 rounded-xl border border-line bg-surface p-5">
        <h2 className="font-display text-lg font-bold">কীভাবে শুরু করব?</h2>
        <ol className="mt-3 grid gap-3 text-sm text-muted sm:grid-cols-3">
          <li className="rounded-lg bg-surface-2 p-3">
            <span className="font-mono text-xs font-semibold text-brand">০১</span>
            <p className="mt-1 text-ink">
              <span className="font-semibold">প্রতিষ্ঠান বাছো</span> — উপরে নিজের বিশ্ববিদ্যালয় বা বোর্ড খুঁজে নাও।
            </p>
          </li>
          <li className="rounded-lg bg-surface-2 p-3">
            <span className="font-mono text-xs font-semibold text-brand">০২</span>
            <p className="mt-1 text-ink">
              <span className="font-semibold">মোড বাছো</span> — সময় ধরে দিতে চাইলে পরীক্ষা মোড, শিখতে চাইলে প্র্যাকটিস মোড।
            </p>
          </li>
          <li className="rounded-lg bg-surface-2 p-3">
            <span className="font-mono text-xs font-semibold text-brand">০৩</span>
            <p className="mt-1 text-ink">
              <span className="font-semibold">উত্তর ও সমাধান দেখো</span> — ভুল হলে রিপোর্ট করে জানাতে পারো, আমরা ঠিক করব।
            </p>
          </li>
        </ol>
      </section>
    </main>
  );
}
