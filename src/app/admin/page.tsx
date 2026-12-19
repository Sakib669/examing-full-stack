"use client";

import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import * as Tabs from "@radix-ui/react-tabs";
import {
  ArrowClockwise,
  FloppyDisk,
  SignOut,
  ShieldCheck,
  UploadSimple,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { QuestionEditor } from "@/components/admin/question-editor";
import { Button } from "@/components/ui/button";
import { formatDateTimeBn, toBn } from "@/lib/bn";
import { cn } from "@/lib/cn";
import type { AdminView } from "@/lib/admin-auth";

const loginSchema = z.object({
  email: z.string().trim().email("সঠিক ইমেইল লেখো"),
  password: z.string().min(8, "পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে"),
});

type LoginValues = z.infer<typeof loginSchema>;

async function apiRequest<T>(
  url: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers: options.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const payload = (await response.json().catch(() => ({}))) as
    | T
    | { error?: { code?: string; message?: string } };
  if (!response.ok) {
    const errorPayload = payload as { error?: { message?: string } };
    const error = new Error(errorPayload.error?.message ?? "অনুরোধ ব্যর্থ হয়েছে") as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return payload as T;
}

function LoginForm({ onLoggedIn }: { onLoggedIn: (admin: AdminView) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginValues) {
    try {
      const payload = await apiRequest<{ admin: AdminView }>("/api/v1/admin/auth/login", {
        method: "POST",
        body: values,
      });
      toast.success("অ্যাডমিন প্যানেলে স্বাগতম");
      onLoggedIn(payload.admin);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "লগইন করা যায়নি");
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <div className="rounded-xl border border-line bg-surface p-5 sm:p-6">
        <span className="grid h-12 w-12 place-items-center rounded-lg bg-brand-soft text-brand-strong">
          <ShieldCheck size={26} weight="duotone" />
        </span>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">অ্যাডমিন লগইন</h1>
        <p className="mt-1 text-sm text-muted">
          প্রশ্ন, রিপোর্ট, ইমপোর্ট ও টিম ম্যানেজ করার জন্য ব্যক্তিগত অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করো।
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-3.5" noValidate>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">ইমেইল</span>
            <input
              type="email"
              autoComplete="username"
              {...register("email")}
              className="min-h-12 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
              placeholder="admin@example.com"
            />
            {errors.email ? <span className="mt-1 block text-xs text-danger">{errors.email.message}</span> : null}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">পাসওয়ার্ড</span>
            <input
              type="password"
              autoComplete="current-password"
              {...register("password")}
              className="min-h-12 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
              placeholder="••••••••"
            />
            {errors.password ? (
              <span className="mt-1 block text-xs text-danger">{errors.password.message}</span>
            ) : null}
          </label>
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "লগইন হচ্ছে..." : "লগইন করো"}
          </Button>
        </form>
      </div>
    </main>
  );
}

function PanelHeader({ title, onRefresh }: { title: string; onRefresh: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="font-display text-lg font-bold">{title}</h2>
      <Button variant="ghost" size="sm" onClick={onRefresh}>
        <ArrowClockwise size={16} />
        রিফ্রেশ
      </Button>
    </div>
  );
}

const ISSUE_LABELS: Record<string, string> = {
  WRONG_ANSWER: "উত্তর ভুল",
  TYPO: "বানান/টাইপো",
  BROKEN_IMAGE: "ছবি সমস্যা",
  WRONG_CHAPTER: "অধ্যায় ভুল",
};

const REPORT_STATUS_LABELS: Record<string, string> = {
  OPEN: "খোলা",
  RESOLVED: "সমাধান হয়েছে",
  DISMISSED: "বাদ দেওয়া হয়েছে",
};

function ReportsPanel({
  admin,
  onEditQuestion,
}: {
  admin: AdminView;
  onEditQuestion: (questionId: number) => void;
}) {
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [loading, setLoading] = useState(true);
  const canWrite = admin.role === "SUPER_ADMIN" || admin.canWrite;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<{ items: Record<string, any>[] }>("/api/v1/admin/reports");
      setItems(payload.items);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "রিপোর্ট আনা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateStatus(id: number, status: string) {
    try {
      await apiRequest(`/api/v1/admin/reports/${id}`, { method: "PATCH", body: { status } });
      toast.success("রিপোর্টের অবস্থা বদলানো হয়েছে");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "পরিবর্তন করা যায়নি");
    }
  }

  return (
    <div>
      <PanelHeader title="প্রশ্নের রিপোর্ট" onRefresh={() => void refresh()} />
      {loading ? (
        <p className="text-sm text-muted">আনা হচ্ছে...</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
          এখন কোনো রিপোর্ট নেই।
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((report) => (
            <article key={report.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">
                  {ISSUE_LABELS[report.issueType] ?? report.issueType}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    report.status === "OPEN" ? "bg-brand-soft text-brand-strong" : "bg-chip text-muted",
                  )}
                >
                  {REPORT_STATUS_LABELS[report.status] ?? report.status}
                </span>
                <span className="text-xs text-muted">{formatDateTimeBn(report.createdAt)}</span>
              </div>
              <p className="mt-2.5 text-sm font-medium leading-relaxed text-ink">
                {report.question?.bodyText}
              </p>
              <p className="mt-1 text-xs text-muted">
                প্রশ্ন #{toBn(report.questionId)} · {report.question?.subject?.nameBn ?? ""} ·{" "}
                {report.question?.section?.group?.titleBn ?? ""} · সঠিক উত্তর: {report.question?.correctKey}
              </p>
              {report.note ? (
                <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-ink">“{report.note}”</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => onEditQuestion(report.questionId)}
                >
                  সম্পাদনা করো
                </Button>
                {report.status === "OPEN" ? (
                  <>
                    <Button
                      size="sm"
                      disabled={!canWrite}
                      onClick={() => void updateStatus(report.id, "RESOLVED")}
                    >
                      সমাধান হয়েছে
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!canWrite}
                      onClick={() => void updateStatus(report.id, "DISMISSED")}
                    >
                      বাদ দাও
                    </Button>
                  </>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const PAPER_STATUS_LABELS: Record<string, string> = {
  DRAFT: "খসড়া",
  PUBLISHED: "প্রকাশিত",
  ARCHIVED: "আর্কাইভ",
};

function PapersPanel({ admin }: { admin: AdminView }) {
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [loading, setLoading] = useState(true);
  const canWrite = admin.role === "SUPER_ADMIN" || admin.canWrite;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<{ items: Record<string, any>[] }>("/api/v1/admin/papers");
      setItems(payload.items);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "পেপার আনা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function publish(id: number) {
    try {
      await apiRequest(`/api/v1/admin/papers/${id}/publish`, { method: "PATCH" });
      toast.success("পেপার প্রকাশ করা হয়েছে");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "প্রকাশ করা যায়নি");
    }
  }

  return (
    <div>
      <PanelHeader title="পেপারসমূহ" onRefresh={() => void refresh()} />
      {loading ? (
        <p className="text-sm text-muted">আনা হচ্ছে...</p>
      ) : (
        <div className="space-y-3">
          {items.map((paper) => (
            <article key={paper.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted">{paper.institution?.nameBn}</p>
                  <h3 className="font-display text-base font-bold leading-snug">
                    {paper.unitOrGroup} · {toBn(paper.sessionLabel)}
                  </h3>
                  <p className="text-xs text-muted">
                    {paper.shiftLabel} · {toBn(paper.questionCount)}টি প্রশ্ন · সংস্করণ {toBn(paper.version)}
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    paper.status === "PUBLISHED" ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn",
                  )}
                >
                  {PAPER_STATUS_LABELS[paper.status] ?? paper.status}
                </span>
              </div>
              {paper.status === "DRAFT" ? (
                <div className="mt-3">
                  <Button size="sm" disabled={!canWrite || paper.questionCount === 0} onClick={() => void publish(paper.id)}>
                    প্রকাশ করো
                  </Button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const IMPORT_TEMPLATE = {
  idempotencyKey: "import-2026-01-example",
  institutionSlug: "dhaka-board",
  unitOrGroup: "Physics 1st Paper",
  sessionLabel: "2023",
  shiftLabel: "Main",
  examStage: "MAIN_MCQ",
  targetGroups: ["SCIENCE"],
  language: "BN",
  mcqDurationMinutes: 25,
  totalPrintedQuestions: 1,
  maxAnswerableQuestions: 1,
  totalMcqMarks: 1,
  overallPassMark: null,
  secondTimerPenalty: null,
  admittedSecondTimerPenalty: null,
  hasWrittenPartSkipped: false,
  sourceNoteBn: "উদাহরণ ইমপোর্ট",
  sectionGroups: [
    {
      titleBn: "এমসিকিউ অংশ",
      applicantStream: null,
      ruleType: "MANDATORY",
      pickCount: null,
      sections: [
        {
          subjectSlug: "physics",
          titleBn: "পদার্থবিজ্ঞান ১ম পত্র",
          questionCount: 1,
          maxAnswerableCount: null,
          marksPerQuestion: 1,
          negativeMark: 0,
          passMark: null,
          questions: [
            {
              questionNo: 1,
              bodyText: "নমুনা প্রশ্ন?",
              options: [
                { key: "ক", text: "বিকল্প ক" },
                { key: "খ", text: "বিকল্প খ" },
              ],
              correctKey: "ক",
              solutions: [{ methodType: "STANDARD", titleBn: "মূল পদ্ধতি", contentText: "ব্যাখ্যা।" }],
            },
          ],
        },
      ],
    },
  ],
};

function ImportsPanel({ admin }: { admin: AdminView }) {
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [loading, setLoading] = useState(true);
  const [jsonText, setJsonText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const canWrite = admin.role === "SUPER_ADMIN" || admin.canWrite;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<{ items: Record<string, any>[] }>("/api/v1/admin/imports");
      setItems(payload.items);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ইমপোর্ট তালিকা আনা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submitImport() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      toast.error("JSON ঠিক নেই");
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiRequest<{ paperId: number; status: string; replayed?: boolean; batchId: number }>(
        "/api/v1/admin/imports",
        { method: "POST", body: parsed },
      );
      toast.success(
        result.replayed
          ? `আগেই ইমপোর্ট হয়েছে (পেপার #${toBn(result.paperId)})`
          : `ইমপোর্ট সম্পন্ন — খসড়া পেপার #${toBn(result.paperId)}`,
      );
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ইমপোর্ট ব্যর্থ হয়েছে");
      await refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PanelHeader title="ইমপোর্ট" onRefresh={() => void refresh()} />
      <div className="mb-4 rounded-xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold">নতুন পেপার ইমপোর্ট (JSON)</h3>
          <Button
            variant="soft"
            size="sm"
            type="button"
            onClick={() => setJsonText(JSON.stringify(IMPORT_TEMPLATE, null, 2))}
          >
            উদাহরণ বসাও
          </Button>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          একই <span className="font-mono">idempotencyKey</span> দিয়ে আবার পাঠালে নতুন পেপার তৈরি হবে না — ব্যর্থ ইমপোর্ট এক ক্লিকে আবার চেষ্টা করা যায়।
        </p>
        <textarea
          value={jsonText}
          onChange={(event) => setJsonText(event.target.value)}
          rows={8}
          spellCheck={false}
          placeholder="ইমপোর্ট JSON এখানে বসাও"
          className="mt-3 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
        />
        <Button className="mt-3 w-full sm:w-auto" onClick={() => void submitImport()} disabled={!canWrite || submitting || !jsonText.trim()}>
          <UploadSimple size={18} />
          {submitting ? "ইমপোর্ট হচ্ছে..." : "ইমপোর্ট করো"}
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted">আনা হচ্ছে...</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
          এখনো কোনো ইমপোর্ট ব্যাচ নেই।
        </p>
      ) : (
        <div className="space-y-2.5">
          {items.map((batch) => (
            <article key={batch.id} className="rounded-xl border border-line bg-surface p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-semibold text-ink">{batch.idempotencyKey}</span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    batch.status === "COMPLETED"
                      ? "bg-ok-soft text-ok"
                      : batch.status === "FAILED"
                        ? "bg-danger-soft text-danger"
                        : "bg-warn-soft text-warn",
                  )}
                >
                  {batch.status}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">
                ব্যাচ #{toBn(batch.id)} · {toBn(batch.totalQuestions)}টি প্রশ্ন · রিট্রাই {toBn(batch.retryCount)}
                {batch.paperId ? ` · পেপার #${toBn(batch.paperId)}` : ""} · {formatDateTimeBn(batch.createdAt)}
              </p>
              {batch.errorLog ? (
                <p className="mt-1.5 rounded-lg bg-danger-soft px-2.5 py-1.5 text-xs text-danger">{batch.errorLog}</p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "সুপার অ্যাডমিন",
  EDITOR: "এডিটর",
  VIEWER: "ভিউয়ার",
};

function TeamPanel({ admin }: { admin: AdminView }) {
  const [items, setItems] = useState<AdminView[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "EDITOR" });
  const [creating, setCreating] = useState(false);
  const isSuper = admin.role === "SUPER_ADMIN";

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<{ items: AdminView[] }>("/api/v1/admin/team");
      setItems(payload.items);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "টিম আনা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateMember(adminId: number, changes: Record<string, unknown>) {
    try {
      await apiRequest("/api/v1/admin/team", { method: "PATCH", body: { adminId, ...changes } });
      toast.success("সদস্যের অনুমতি হালনাগাদ হয়েছে");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "পরিবর্তন করা যায়নি");
    }
  }

  async function createMember() {
    setCreating(true);
    try {
      await apiRequest("/api/v1/admin/team", {
        method: "POST",
        body: { ...form, role: form.role, canRead: true, canWrite: form.role !== "VIEWER" },
      });
      toast.success("নতুন সদস্য যোগ হয়েছে");
      setForm({ name: "", email: "", password: "", role: "EDITOR" });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "সদস্য যোগ করা যায়নি");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div>
      <PanelHeader title="অ্যাডমিন টিম" onRefresh={() => void refresh()} />
      {isSuper ? (
        <div className="mb-4 rounded-xl border border-line bg-surface p-4">
          <h3 className="font-display text-base font-bold">নতুন সদস্য যোগ করো</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="নাম"
              className="min-h-12 rounded-lg border border-line bg-surface px-3 text-sm"
            />
            <input
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="ইমেইল"
              type="email"
              className="min-h-12 rounded-lg border border-line bg-surface px-3 text-sm"
            />
            <input
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="পাসওয়ার্ড (৮+ অক্ষর)"
              type="password"
              className="min-h-12 rounded-lg border border-line bg-surface px-3 text-sm"
            />
            <select
              value={form.role}
              onChange={(event) => setForm({ ...form, role: event.target.value })}
              className="min-h-12 rounded-lg border border-line bg-surface px-3 text-sm"
            >
              <option value="EDITOR">এডিটর</option>
              <option value="VIEWER">ভিউয়ার</option>
              <option value="SUPER_ADMIN">সুপার অ্যাডমিন</option>
            </select>
          </div>
          <Button
            className="mt-3 w-full sm:w-auto"
            onClick={() => void createMember()}
            disabled={creating || !form.name.trim() || !form.email.trim() || form.password.length < 8}
          >
            <FloppyDisk size={18} />
            {creating ? "যোগ হচ্ছে..." : "সদস্য যোগ করো"}
          </Button>
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted">আনা হচ্ছে...</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((member) => (
            <article key={member.id} className="rounded-xl border border-line bg-surface p-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold">{member.name}</h3>
                  <p className="truncate text-xs text-muted">{member.email}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-strong">
                    {ROLE_LABELS[member.role] ?? member.role}
                  </span>
                  {member.isSuspended ? (
                    <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger">
                      স্থগিত
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                <span className={cn("rounded-full px-2 py-0.5", member.canRead ? "bg-ok-soft text-ok" : "bg-chip text-muted")}>
                  পড়তে {member.canRead ? "পারে" : "পারে না"}
                </span>
                <span className={cn("rounded-full px-2 py-0.5", member.canWrite ? "bg-ok-soft text-ok" : "bg-chip text-muted")}>
                  লিখতে {member.canWrite ? "পারে" : "পারে না"}
                </span>
                <span className={cn("rounded-full px-2 py-0.5", member.canDelete ? "bg-ok-soft text-ok" : "bg-chip text-muted")}>
                  মুছতে {member.canDelete ? "পারে" : "পারে না"}
                </span>
              </div>
              {isSuper && member.id !== admin.id ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void updateMember(member.id, { canRead: !member.canRead })}>
                    পড়া {member.canRead ? "বন্ধ" : "চালু"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void updateMember(member.id, { canWrite: !member.canWrite })}>
                    লেখা {member.canWrite ? "বন্ধ" : "চালু"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void updateMember(member.id, { canDelete: !member.canDelete })}>
                    মোছা {member.canDelete ? "বন্ধ" : "চালু"}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void updateMember(member.id, { isSuspended: !member.isSuspended })}>
                    {member.isSuspended ? "সচল করো" : "স্থগিত করো"}
                  </Button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: "লগইন সফল",
  LOGIN_FAILED: "লগইন ব্যর্থ",
  CREATE: "তৈরি",
  UPDATE: "হালনাগাদ",
  SOFT_DELETE: "নরম মুছে ফেলা",
  RESTORE: "ফিরিয়ে আনা",
  BULK_IMPORT: "বাল্ক ইমপোর্ট",
  PERMISSION_CHANGED: "অনুমতি পরিবর্তন",
  CACHE_PURGE: "ক্যাশ পরিষ্কার",
};

function AuditPanel() {
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiRequest<{ items: Record<string, any>[] }>("/api/v1/admin/audit-logs?limit=50");
      setItems(payload.items);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "অডিট লগ আনা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div>
      <PanelHeader title="অডিট লগ" onRefresh={() => void refresh()} />
      {loading ? (
        <p className="text-sm text-muted">আনা হচ্ছে...</p>
      ) : (
        <div className="space-y-2">
          {items.map((log) => (
            <article key={log.id} className="rounded-xl border border-line bg-surface p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-chip px-2.5 py-0.5 text-xs font-semibold text-ink">
                  {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                </span>
                <span className="font-mono text-[11px] text-muted">{formatDateTimeBn(log.createdAt)}</span>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {log.adminUser?.email ?? "সিস্টেম"} {log.targetType ? `· ${log.targetType} #${toBn(log.targetId ?? "-")}` : ""}
                {log.deviceLabel ? ` · ${log.deviceLabel}` : ""}
                {log.ipAddress ? ` · ${log.ipAddress}` : ""}
              </p>
              {log.beforeJson || log.afterJson ? (
                <details className="mt-1.5">
                  <summary className="cursor-pointer text-xs font-semibold text-brand">আগে/পরে দেখো</summary>
                  <pre className="mt-1.5 max-h-56 overflow-auto rounded-lg bg-surface-2 p-2.5 font-mono text-[11px] leading-relaxed">
                    {JSON.stringify({ before: log.beforeJson, after: log.afterJson }, null, 2)}
                  </pre>
                </details>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

const TAB_DEFS = [
  { value: "reports", label: "রিপোর্ট" },
  { value: "questions", label: "প্রশ্ন" },
  { value: "papers", label: "পেপার" },
  { value: "imports", label: "ইমপোর্ট" },
  { value: "team", label: "টিম" },
  { value: "audit", label: "অডিট লগ" },
];

export default function AdminPage() {
  const [checking, setChecking] = useState(true);
  const [admin, setAdmin] = useState<AdminView | null>(null);
  const [tab, setTab] = useState("reports");
  const [editingQuestionId, setEditingQuestionId] = useState<number | null>(null);

  function openQuestionEditor(questionId: number) {
    setEditingQuestionId(questionId);
    setTab("questions");
  }

  useEffect(() => {
    apiRequest<{ admin: AdminView }>("/api/v1/admin/auth/me")
      .then((payload) => setAdmin(payload.admin))
      .catch(() => setAdmin(null))
      .finally(() => setChecking(false));
  }, []);

  async function logout() {
    await apiRequest("/api/v1/admin/auth/logout", { method: "POST" }).catch(() => undefined);
    setAdmin(null);
    toast.success("লগআউট হয়েছে");
  }

  if (checking) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-8">
        <div className="h-40 animate-pulse rounded-xl border border-line bg-surface" />
      </main>
    );
  }

  if (!admin) {
    return <LoginForm onLoggedIn={setAdmin} />;
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-10 pt-5 sm:pt-8">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-lg bg-brand-soft text-brand-strong">
            <ShieldCheck size={26} weight="duotone" />
          </span>
          <div>
            <h1 className="font-display text-xl font-bold leading-tight tracking-tight">অ্যাডমিন প্যানেল</h1>
            <p className="text-sm text-muted">
              {admin.name} · {ROLE_LABELS[admin.role] ?? admin.role}
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => void logout()}>
          <SignOut size={18} />
          লগআউট
        </Button>
      </header>

      <Tabs.Root value={tab} onValueChange={setTab} className="mt-4">
        <Tabs.List className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1.5">
          {TAB_DEFS.map((item) => (
            <Tabs.Trigger
              key={item.value}
              value={item.value}
              className="min-h-11 shrink-0 rounded-lg px-3.5 text-sm font-semibold text-muted transition-colors data-[state=active]:bg-brand-soft data-[state=active]:text-brand-strong"
            >
              {item.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="reports" className="mt-4 focus:outline-none">
          <ReportsPanel admin={admin} onEditQuestion={openQuestionEditor} />
        </Tabs.Content>
        <Tabs.Content value="questions" className="mt-4 focus:outline-none">
          <QuestionEditor admin={admin} initialQuestionId={editingQuestionId} />
        </Tabs.Content>
        <Tabs.Content value="papers" className="mt-4 focus:outline-none">
          <PapersPanel admin={admin} />
        </Tabs.Content>
        <Tabs.Content value="imports" className="mt-4 focus:outline-none">
          <ImportsPanel admin={admin} />
        </Tabs.Content>
        <Tabs.Content value="team" className="mt-4 focus:outline-none">
          <TeamPanel admin={admin} />
        </Tabs.Content>
        <Tabs.Content value="audit" className="mt-4 focus:outline-none">
          <AuditPanel />
        </Tabs.Content>
      </Tabs.Root>
    </main>
  );
}
