"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Flag, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const ISSUE_TYPES = [
  { value: "WRONG_ANSWER", label: "সঠিক উত্তর ভুল দেখাচ্ছে" },
  { value: "TYPO", label: "বানান বা টাইপো ভুল" },
  { value: "BROKEN_IMAGE", label: "ছবি দেখা যাচ্ছে না" },
  { value: "WRONG_CHAPTER", label: "অধ্যায়ের নাম ভুল" },
] as const;

type IssueType = (typeof ISSUE_TYPES)[number]["value"];

export function ReportDialog({
  questionId,
  triggerLabel = "রিপোর্ট করো",
  triggerClassName,
}: {
  questionId: number;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [issueType, setIssueType] = useState<IssueType>("WRONG_ANSWER");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setSubmitting(true);
    try {
      const response = await fetch("/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, issueType, note: note.trim() || undefined }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "রিপোর্ট পাঠানো যায়নি");
      }
      toast.success("রিপোর্ট পাঠানো হয়েছে। ধন্যবাদ!");
      setOpen(false);
      setNote("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "রিপোর্ট পাঠানো যায়নি");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={
            triggerClassName ??
            "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted transition-colors hover:bg-chip hover:text-ink"
          }
        >
          <Flag size={15} />
          {triggerLabel}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content className="fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[85dvh] max-w-md overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-lg sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:-translate-x-1/2 sm:-translate-y-1/2">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-display text-lg font-bold">সমস্যা জানাও</Dialog.Title>
              <Dialog.Description className="text-sm text-muted">
                কোন সমস্যাটি দেখছ? আমরা যাচাই করে ঠিক করব।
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

          <div className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">সমস্যার ধরন</span>
              <select
                value={issueType}
                onChange={(event) => setIssueType(event.target.value as IssueType)}
                className="min-h-12 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
              >
                {ISSUE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">সংক্ষিপ্ত নোট (ঐচ্ছিক)</span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                rows={3}
                placeholder="যেমন: বিকল্প খ-এর মান আসলে ৫ হওয়া উচিত"
                className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted/70"
              />
            </label>
            <div className="flex gap-2 pt-1">
              <Button type="button" variant="secondary" className="flex-1" onClick={() => setOpen(false)}>
                বাতিল
              </Button>
              <Button type="button" className="flex-1" onClick={submit} disabled={submitting}>
                {submitting ? "পাঠানো হচ্ছে..." : "পাঠাও"}
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
