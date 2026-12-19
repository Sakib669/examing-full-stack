"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { StartAttemptResponse, SubmitAttemptResponse } from "@/services/exam";

type ExamState = {
  paperId: number | null;
  attempt: StartAttemptResponse | null;
  answers: Record<number, string>;
  clientDeadline: number;
  result: SubmitAttemptResponse | null;
  setAttempt: (paperId: number, attempt: StartAttemptResponse) => void;
  setAnswer: (questionId: number, selectedKey: string) => void;
  toggleAnswer: (questionId: number, selectedKey: string) => void;
  setResult: (result: SubmitAttemptResponse) => void;
  reset: () => void;
};

export const useExamStore = create<ExamState>()(
  persist(
    (set) => ({
      paperId: null,
      attempt: null,
      answers: {},
      clientDeadline: 0,
      result: null,
      setAttempt: (paperId, attempt) =>
        set({
          paperId,
          attempt,
          answers: {},
          clientDeadline: Date.now() + Math.max(0, attempt.attempt.expiresAt - attempt.attempt.serverNow),
          result: null,
        }),
      setAnswer: (questionId, selectedKey) =>
        set((state) => ({ answers: { ...state.answers, [questionId]: selectedKey } })),
      toggleAnswer: (questionId, selectedKey) =>
        set((state) => {
          const next = { ...state.answers };
          if (next[questionId] === selectedKey) {
            delete next[questionId];
          } else {
            next[questionId] = selectedKey;
          }
          return { answers: next };
        }),
      setResult: (result) => set({ result }),
      reset: () =>
        set({ paperId: null, attempt: null, answers: {}, clientDeadline: 0, result: null }),
    }),
    {
      name: "examing-exam-v1",
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
    },
  ),
);
