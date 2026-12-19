"use client";

import { useCallback, useEffect, useState } from "react";
import { FloppyDisk, MagnifyingGlass, Plus, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";
import { MediaPicker } from "@/components/admin/media-picker";
import { MathText } from "@/components/math-text";
import { Button } from "@/components/ui/button";
import type { AdminView } from "@/lib/admin-auth";
import { toBn } from "@/lib/bn";

type OptionDraft = {
  key: string;
  text: string;
  imageUrl: string | null;
};

type SolutionMethod = "STANDARD" | "SHORTCUT" | "ALTERNATIVE" | "CONCEPTUAL";

type SolutionDraft = {
  methodType: SolutionMethod;
  titleBn: string;
  contentText: string;
  imageUrl: string | null;
  isPrimary: boolean;
};

type ChapterItem = {
  id: number;
  nameBn: string;
  orderNo: number;
};

type LoadedQuestion = {
  id: number;
  questionNo: number;
  bodyText: string;
  imageUrl: string | null;
  optionsJson: OptionDraft[];
  correctKey: string;
  chapterId: number | null;
  subject?: { id: number; nameBn: string } | null;
  section?: {
    titleBn: string;
    group?: {
      paperId?: number | null;
      paper?: {
        unitOrGroup: string;
        sessionLabel: string;
        institution?: { nameBn: string } | null;
      } | null;
    } | null;
  } | null;
  solutions: SolutionDraft[];
  chapters: ChapterItem[];
};

const METHOD_LABELS: Record<SolutionMethod, string> = {
  STANDARD: "মূল পদ্ধতি",
  SHORTCUT: "শর্টকাট",
  ALTERNATIVE: "বিকল্প",
  CONCEPTUAL: "কনসেপ্ট",
};

const DEFAULT_KEYS = ["ক", "খ", "গ", "ঘ", "ঙ", "চ"];

export function QuestionEditor({
  admin,
  initialQuestionId,
  onSaved,
}: {
  admin: AdminView;
  initialQuestionId: number | null;
  onSaved?: () => void;
}) {
  const canWrite = admin.role === "SUPER_ADMIN" || admin.canWrite;
  const [lookupId, setLookupId] = useState(initialQuestionId ? String(initialQuestionId) : "");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [meta, setMeta] = useState<Pick<LoadedQuestion, "id" | "questionNo" | "subject" | "section" | "chapters"> | null>(null);

  const [bodyText, setBodyText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [options, setOptions] = useState<OptionDraft[]>([]);
  const [correctKey, setCorrectKey] = useState("");
  const [chapterId, setChapterId] = useState<number | null>(null);
  const [solutions, setSolutions] = useState<SolutionDraft[]>([]);
  const [editReason, setEditReason] = useState("");

  const loadQuestion = useCallback(async (id: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/admin/questions/${id}`);
      const payload = (await res.json().catch(() => ({}))) as {
        question?: LoadedQuestion;
        error?: { message?: string };
      };
      if (!res.ok || !payload.question) {
        throw new Error(payload.error?.message ?? "প্রশ্ন আনা যায়নি");
      }
      const q = payload.question;
      setMeta({
        id: q.id,
        questionNo: q.questionNo,
        subject: q.subject,
        section: q.section,
        chapters: q.chapters ?? [],
      });
      setBodyText(q.bodyText);
      setImageUrl(q.imageUrl ?? null);
      setOptions(
        (q.optionsJson ?? []).map((opt) => ({
          key: opt.key,
          text: opt.text,
          imageUrl: opt.imageUrl ?? null,
        })),
      );
      setCorrectKey(q.correctKey);
      setChapterId(q.chapterId ?? null);
      setSolutions(
        (q.solutions ?? []).map((sol, idx) => ({
          methodType: sol.methodType ?? "STANDARD",
          titleBn: sol.titleBn,
          contentText: sol.contentText,
          imageUrl: sol.imageUrl ?? null,
          isPrimary: sol.isPrimary ?? idx === 0,
        })),
      );
      setEditReason("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "প্রশ্ন আনা যায়নি");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuestionId) {
      setLookupId(String(initialQuestionId));
      void loadQuestion(initialQuestionId);
    }
  }, [initialQuestionId, loadQuestion]);

  function handleLookupSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = Number(lookupId.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      toast.error("সঠিক প্রশ্ন আইডি লেখো");
      return;
    }
    void loadQuestion(parsed);
  }

  function addOption() {
    if (options.length >= 6) return;
    const used = new Set(options.map((opt) => opt.key));
    const nextKey = DEFAULT_KEYS.find((k) => !used.has(k)) ?? `O${options.length + 1}`;
    setOptions([...options, { key: nextKey, text: "", imageUrl: null }]);
  }

  function removeOption(index: number) {
    if (options.length <= 2) return;
    const removed = options[index];
    const next = options.filter((_, idx) => idx !== index);
    setOptions(next);
    if (removed && correctKey === removed.key) {
      setCorrectKey(next[0]?.key ?? "");
    }
  }

  function addSolution() {
    if (solutions.length >= 8) return;
    setSolutions([
      ...solutions,
      {
        methodType: solutions.length === 0 ? "STANDARD" : "SHORTCUT",
        titleBn: solutions.length === 0 ? "মূল পদ্ধতি" : "শর্টকাট পদ্ধতি",
        contentText: "",
        imageUrl: null,
        isPrimary: solutions.length === 0,
      },
    ]);
  }

  async function saveQuestion() {
    if (!meta) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/admin/questions/${meta.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bodyText,
          imageUrl,
          options,
          correctKey,
          chapterId,
          editReason: editReason.trim() || undefined,
          solutions,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(payload.error?.message ?? "প্রশ্ন সংরক্ষণ করা যায়নি");
      }
      toast.success("প্রশ্ন সংরক্ষণ ও রিপোর্ট সমাধান হয়েছে");
      setEditReason("");
      onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleLookupSubmit}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3.5"
      >
        <label className="sr-only" htmlFor="question-lookup-id">
          প্রশ্ন আইডি
        </label>
        <input
          id="question-lookup-id"
          type="number"
          min={1}
          value={lookupId}
          onChange={(event) => setLookupId(event.target.value)}
          placeholder="প্রশ্ন আইডি (যেমন: 1)"
          className="min-h-11 w-48 rounded-lg border border-line bg-surface-2 px-3 font-mono text-sm text-ink"
        />
        <Button type="submit" size="sm" disabled={loading}>
          <MagnifyingGlass size={16} />
          {loading ? "আনা হচ্ছে..." : "প্রশ্ন আনো"}
        </Button>
      </form>

      {!meta ? (
        <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">
          সম্পাদনা করতে প্রশ্ন আইডি লিখে “প্রশ্ন আনো” চাপো অথবা রিপোর্ট ট্যাব থেকে “সম্পাদনা করো” চাপো।
        </p>
      ) : (
        <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="font-display text-lg font-bold">
                প্রশ্ন #{toBn(meta.id)} (নং {toBn(meta.questionNo)})
              </h2>
              <p className="text-xs text-muted">
                {meta.section?.group?.paper?.institution?.nameBn ?? ""} ·{" "}
                {meta.section?.group?.paper?.unitOrGroup ?? ""} ·{" "}
                {meta.subject?.nameBn ?? ""}
              </p>
            </div>
            <Button onClick={() => void saveQuestion()} disabled={!canWrite || saving}>
              <FloppyDisk size={16} />
              {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করো"}
            </Button>
          </div>

          <div className="grid gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">প্রশ্নের লেখা (KaTeX সমর্থিত)</span>
              <textarea
                value={bodyText}
                onChange={(event) => setBodyText(event.target.value)}
                rows={4}
                disabled={!canWrite}
                className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink"
              />
            </label>
            <div className="rounded-lg border border-dashed border-line bg-surface-2 p-3">
              <span className="mb-1 block text-[11px] font-semibold text-muted">লাইভ প্রিভিউ</span>
              <div className="text-sm leading-relaxed text-ink">
                <MathText text={bodyText || "—"} />
              </div>
            </div>

            <MediaPicker
              label="প্রশ্নের ছবি"
              value={imageUrl}
              onChange={setImageUrl}
              disabled={!canWrite}
            />

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-muted">অধ্যায়</span>
              <select
                value={chapterId ?? ""}
                onChange={(event) =>
                  setChapterId(event.target.value ? Number(event.target.value) : null)
                }
                disabled={!canWrite}
                className="min-h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-sm text-ink sm:max-w-md"
              >
                <option value="">নির্বাচিত নেই</option>
                {meta.chapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {toBn(chapter.orderNo)}. {chapter.nameBn}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2.5 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">বিকল্পসমূহ</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!canWrite || options.length >= 6}
                onClick={addOption}
              >
                <Plus size={14} />
                বিকল্প যোগ করো
              </Button>
            </div>
            {options.map((opt, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border border-line bg-surface-2 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={opt.key}
                    onChange={(event) => {
                      const nextKey = event.target.value;
                      const oldKey = opt.key;
                      const next = [...options];
                      next[idx] = { ...opt, key: nextKey };
                      setOptions(next);
                      if (correctKey === oldKey) setCorrectKey(nextKey);
                    }}
                    disabled={!canWrite}
                    className="min-h-10 w-16 rounded border border-line bg-surface px-2 text-center font-mono text-sm font-bold"
                  />
                  <input
                    value={opt.text}
                    onChange={(event) => {
                      const next = [...options];
                      next[idx] = { ...opt, text: event.target.value };
                      setOptions(next);
                    }}
                    disabled={!canWrite}
                    placeholder="বিকল্পের লেখা"
                    className="min-h-10 min-w-0 flex-1 rounded border border-line bg-surface px-3 text-sm"
                  />
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-ink">
                    <input
                      type="radio"
                      name="correctKey"
                      checked={correctKey === opt.key}
                      onChange={() => setCorrectKey(opt.key)}
                      disabled={!canWrite}
                    />
                    সঠিক
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!canWrite || options.length <= 2}
                    onClick={() => removeOption(idx)}
                    aria-label="বিকল্প বাদ দাও"
                  >
                    <Trash size={14} />
                  </Button>
                </div>
                <MediaPicker
                  label={`বিকল্প ${opt.key} ছবি`}
                  value={opt.imageUrl}
                  onChange={(url) => {
                    const next = [...options];
                    next[idx] = { ...opt, imageUrl: url };
                    setOptions(next);
                  }}
                  disabled={!canWrite}
                />
              </div>
            ))}
          </div>

          <div className="space-y-2.5 border-t border-line pt-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">সমাধানসমূহ</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!canWrite || solutions.length >= 8}
                onClick={addSolution}
              >
                <Plus size={14} />
                সমাধান যোগ করো
              </Button>
            </div>
            {solutions.map((sol, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border border-line bg-surface-2 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sol.methodType}
                    onChange={(event) => {
                      const next = [...solutions];
                      next[idx] = { ...sol, methodType: event.target.value as SolutionMethod };
                      setSolutions(next);
                    }}
                    disabled={!canWrite}
                    className="min-h-10 rounded border border-line bg-surface px-2.5 text-xs font-semibold"
                  >
                    {(Object.keys(METHOD_LABELS) as SolutionMethod[]).map((method) => (
                      <option key={method} value={method}>
                        {METHOD_LABELS[method]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={sol.titleBn}
                    onChange={(event) => {
                      const next = [...solutions];
                      next[idx] = { ...sol, titleBn: event.target.value };
                      setSolutions(next);
                    }}
                    disabled={!canWrite}
                    placeholder="শিরোনাম"
                    className="min-h-10 min-w-0 flex-1 rounded border border-line bg-surface px-3 text-sm"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!canWrite}
                    onClick={() => setSolutions(solutions.filter((_, sIdx) => sIdx !== idx))}
                    aria-label="সমাধান বাদ দাও"
                  >
                    <Trash size={14} />
                  </Button>
                </div>
                <textarea
                  value={sol.contentText}
                  onChange={(event) => {
                    const next = [...solutions];
                    next[idx] = { ...sol, contentText: event.target.value };
                    setSolutions(next);
                  }}
                  rows={3}
                  disabled={!canWrite}
                  placeholder="সমাধানের ব্যাখ্যা (KaTeX সমর্থিত)"
                  className="w-full rounded border border-line bg-surface px-3 py-2 text-sm"
                />
                <MediaPicker
                  label="সমাধানের ছবি"
                  value={sol.imageUrl}
                  onChange={(url) => {
                    const next = [...solutions];
                    next[idx] = { ...sol, imageUrl: url };
                    setSolutions(next);
                  }}
                  disabled={!canWrite}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <input
              value={editReason}
              onChange={(event) => setEditReason(event.target.value)}
              disabled={!canWrite}
              placeholder="সম্পাদনার কারণ (ঐচ্ছিক)"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-sm"
            />
            <Button onClick={() => void saveQuestion()} disabled={!canWrite || saving}>
              <FloppyDisk size={16} />
              {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করো"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
