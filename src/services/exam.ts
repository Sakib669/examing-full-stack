import { z } from "zod";
import { ApiError } from "@/lib/api";
import { randomHex, sha256Hex, signPayload, verifySignedPayload } from "@/lib/crypto";
import { decodeOffsetCursor, encodeOffsetCursor } from "@/lib/cursor";
import { env } from "@/lib/env";
import { decimalToThousandths, fromThousandths } from "@/lib/marks";
import { prisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";
import { incrementExamsCompleted } from "@/services/stats";
import type { Prisma } from "@/generated/prisma/client";
import type {
  AcademicGroup,
  QuestionLanguage,
  SolutionMethodType,
} from "@/generated/prisma/enums";

export const academicGroupSchema = z.enum([
  "SCIENCE",
  "HUMANITIES",
  "BUSINESS_STUDIES",
  "INTERDISCIPLINARY",
]);

export const candidateTypeSchema = z.enum([
  "FIRST_TIMER",
  "SECOND_TIMER",
  "ADMITTED_SECOND_TIMER",
]);

export const NO_SECOND_TIMER_SLUGS = new Set([
  "du",
  "buet",
  "ruet",
  "kuet",
  "cuet",
  "ckruet",
  "jnu",
]);

export type CandidateType = z.infer<typeof candidateTypeSchema>;

export const startAttemptSchema = z.object({
  applicantStream: academicGroupSchema.optional(),
  candidateType: candidateTypeSchema.default("FIRST_TIMER"),
  selectedSectionIds: z.array(z.number().int().positive()).max(40).default([]),
});

export const submitAttemptSchema = z.object({
  token: z.string().min(10).max(6000),
  answers: z
    .array(
      z.object({
        questionId: z.number().int().positive(),
        selectedKey: z.string().max(12).nullable().optional(),
      }),
    )
    .max(1000)
    .default([]),
});

export type OptionView = {
  key: string;
  text: string;
  imageUrl: string | null;
};

export type PassageView = {
  id: number;
  titleBn: string | null;
  contentText: string;
  imageUrl: string | null;
};

export type SolutionView = {
  id: number;
  methodType: SolutionMethodType;
  titleBn: string;
  contentText: string;
  imageUrl: string | null;
  sortOrder: number;
  isPrimary: boolean;
};

type DecimalLike = { toString(): string };

type AttemptTokenSection = {
  sectionId: number;
  questionIds: number[];
};

type AttemptTokenPayload = {
  v: 1;
  paperId: number;
  startedAt: number;
  expiresAt: number;
  shuffleSeed: string;
  applicantStream: AcademicGroup;
  candidateType: CandidateType;
  lockedSections: AttemptTokenSection[];
};

function parseOptions(optionsJson: unknown): OptionView[] {
  if (!Array.isArray(optionsJson)) {
    return [];
  }
  const options: OptionView[] = [];
  for (const raw of optionsJson) {
    if (!raw || typeof raw !== "object") {
      continue;
    }
    const item = raw as { key?: unknown; text?: unknown; imageUrl?: unknown };
    if (typeof item.key !== "string" || typeof item.text !== "string") {
      continue;
    }
    options.push({
      key: item.key,
      text: item.text,
      imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : null,
    });
  }
  return options;
}

function mapPassage(passage: PassageView | null | undefined): PassageView | null {
  if (!passage) {
    return null;
  }
  return {
    id: passage.id,
    titleBn: passage.titleBn,
    contentText: passage.contentText,
    imageUrl: passage.imageUrl,
  };
}

const startPaperSelect = {
  id: true,
  status: true,
  unitOrGroup: true,
  sessionLabel: true,
  shiftLabel: true,
  examStage: true,
  targetGroups: true,
  language: true,
  mcqDurationMinutes: true,
  totalPrintedQuestions: true,
  maxAnswerableQuestions: true,
  totalMcqMarks: true,
  overallPassMark: true,
  secondTimerPenalty: true,
  admittedSecondTimerPenalty: true,
  hasWrittenPartSkipped: true,
  sourceNoteBn: true,
  institution: {
    select: { slug: true, shortCode: true, logoUrl: true, nameBn: true, nameEn: true },
  },
  sectionGroups: {
    orderBy: { sortOrder: "asc" as const },
    select: {
      id: true,
      titleBn: true,
      applicantStream: true,
      ruleType: true,
      pickCount: true,
      sortOrder: true,
      sections: {
        orderBy: { sortOrder: "asc" as const },
        select: {
          id: true,
          titleBn: true,
          questionCount: true,
          maxAnswerableCount: true,
          marksPerQuestion: true,
          negativeMark: true,
          passMark: true,
          sortOrder: true,
          subject: { select: { nameBn: true } },
          questions: {
            orderBy: { questionNo: "asc" as const },
            select: {
              id: true,
              questionNo: true,
              bodyText: true,
              imageUrl: true,
              optionsJson: true,
              passage: {
                select: { id: true, titleBn: true, contentText: true, imageUrl: true },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ExamPaperSelect;

export type StartAttemptResponse = {
  paper: {
    id: number;
    unitOrGroup: string;
    sessionLabel: string;
    shiftLabel: string;
    examStage: string;
    targetGroups: AcademicGroup[];
    language: QuestionLanguage;
    mcqDurationMinutes: number;
    totalPrintedQuestions: number;
    maxAnswerableQuestions: number;
    totalMcqMarks: string;
    overallPassMark: string | null;
    secondTimerPenalty: string | null;
    admittedSecondTimerPenalty: string | null;
    hasWrittenPartSkipped: boolean;
    sourceNoteBn: string | null;
    institution: {
      slug: string;
      shortCode: string | null;
      logoUrl: string | null;
      nameBn: string;
      nameEn: string;
    };
  };
  attempt: {
    token: string;
    startedAt: number;
    expiresAt: number;
    serverNow: number;
    timeLimitSeconds: number;
    shuffleSeed: string;
    applicantStream: AcademicGroup;
    candidateType: CandidateType;
  };
  sections: Array<{
    id: number;
    groupId: number;
    groupTitleBn: string;
    titleBn: string;
    subjectNameBn: string;
    questionCount: number;
    maxAnswerableCount: number | null;
    marksPerQuestion: string;
    negativeMark: string;
    passMark: string | null;
    questions: Array<{
      id: number;
      questionNo: number;
      bodyText: string;
      imageUrl: string | null;
      options: OptionView[];
      passage: PassageView | null;
    }>;
  }>;
};

export async function startAttempt(
  paperId: number,
  input: z.infer<typeof startAttemptSchema>,
): Promise<StartAttemptResponse> {
  const paper = await prisma.examPaper.findUnique({
    where: { id: paperId },
    select: startPaperSelect,
  });

  if (!paper || paper.status !== "PUBLISHED") {
    throw new ApiError(404, "PAPER_NOT_FOUND", "Paper was not found");
  }

  if (NO_SECOND_TIMER_SLUGS.has(paper.institution.slug) && input.candidateType !== "FIRST_TIMER") {
    throw new ApiError(
      400,
      "SECOND_TIMER_NOT_ALLOWED",
      "এই বিশ্ববিদ্যালয়ে দ্বিতীয়বার পরীক্ষা দেওয়ার সুযোগ নেই।",
    );
  }

  const applicantStream: AcademicGroup = input.applicantStream ?? paper.targetGroups[0] ?? "SCIENCE";
  const visibleGroups = paper.sectionGroups.filter(
    (group) => group.applicantStream === null || group.applicantStream === applicantStream,
  );

  if (visibleGroups.length === 0) {
    throw new ApiError(400, "NO_STREAM_SECTIONS", "No sections are available for this stream");
  }

  const visibleSections = visibleGroups.flatMap((group) => group.sections);
  const visibleSectionIds = new Set(visibleSections.map((section) => section.id));
  const requestedIds = input.selectedSectionIds;

  if (new Set(requestedIds).size !== requestedIds.length) {
    throw new ApiError(400, "INVALID_SELECTION", "Duplicate section selection");
  }
  for (const id of requestedIds) {
    if (!visibleSectionIds.has(id)) {
      throw new ApiError(400, "INVALID_SELECTION", "Section selection is invalid for this paper");
    }
  }
  const selected = new Set(requestedIds);

  for (const group of visibleGroups) {
    if (group.ruleType === "MANDATORY") {
      const missing = group.sections.some((section) => !selected.has(section.id));
      if (missing) {
        throw new ApiError(400, "INVALID_SELECTION", `All sections in ${group.titleBn} are required`);
      }
    } else {
      const pickCount = group.pickCount ?? 1;
      const chosen = group.sections.filter((section) => selected.has(section.id)).length;
      if (chosen !== pickCount) {
        throw new ApiError(
          400,
          "INVALID_SELECTION",
          `Choose exactly ${pickCount} section(s) in ${group.titleBn}`,
        );
      }
    }
  }

  const lockedSections: AttemptTokenSection[] = [];
  const responseSections: StartAttemptResponse["sections"] = [];

  for (const group of visibleGroups) {
    for (const section of group.sections) {
      if (!selected.has(section.id)) {
        continue;
      }
      const questionIds = section.questions.map((question) => question.id);
      lockedSections.push({ sectionId: section.id, questionIds });
      responseSections.push({
        id: section.id,
        groupId: group.id,
        groupTitleBn: group.titleBn,
        titleBn: section.titleBn,
        subjectNameBn: section.subject.nameBn,
        questionCount: section.questionCount,
        maxAnswerableCount: section.maxAnswerableCount,
        marksPerQuestion: section.marksPerQuestion.toString(),
        negativeMark: section.negativeMark.toString(),
        passMark: section.passMark ? section.passMark.toString() : null,
        questions: section.questions.map((question) => ({
          id: question.id,
          questionNo: question.questionNo,
          bodyText: question.bodyText,
          imageUrl: question.imageUrl,
          options: parseOptions(question.optionsJson),
          passage: mapPassage(question.passage),
        })),
      });
    }
  }

  const totalServed = responseSections.reduce((sum, section) => sum + section.questions.length, 0);
  if (totalServed === 0) {
    throw new ApiError(400, "NO_QUESTIONS", "This paper has no published questions yet");
  }

  const startedAt = Date.now();
  const expiresAt = startedAt + paper.mcqDurationMinutes * 60_000 + 15_000;
  const tokenPayload: AttemptTokenPayload = {
    v: 1,
    paperId: paper.id,
    startedAt,
    expiresAt,
    shuffleSeed: randomHex(8),
    applicantStream,
    candidateType: input.candidateType,
    lockedSections,
  };
  const token = signPayload(tokenPayload, env.EXAM_HMAC_SECRET);

  return {
    paper: {
      id: paper.id,
      unitOrGroup: paper.unitOrGroup,
      sessionLabel: paper.sessionLabel,
      shiftLabel: paper.shiftLabel,
      examStage: paper.examStage,
      targetGroups: paper.targetGroups,
      language: paper.language,
      mcqDurationMinutes: paper.mcqDurationMinutes,
      totalPrintedQuestions: paper.totalPrintedQuestions,
      maxAnswerableQuestions: paper.maxAnswerableQuestions,
      totalMcqMarks: paper.totalMcqMarks.toString(),
      overallPassMark: paper.overallPassMark ? paper.overallPassMark.toString() : null,
      secondTimerPenalty: paper.secondTimerPenalty ? paper.secondTimerPenalty.toString() : null,
      admittedSecondTimerPenalty: paper.admittedSecondTimerPenalty
        ? paper.admittedSecondTimerPenalty.toString()
        : null,
      hasWrittenPartSkipped: paper.hasWrittenPartSkipped,
      sourceNoteBn: paper.sourceNoteBn,
      institution: paper.institution,
    },
    attempt: {
      token,
      startedAt,
      expiresAt,
      serverNow: startedAt,
      timeLimitSeconds: paper.mcqDurationMinutes * 60,
      shuffleSeed: tokenPayload.shuffleSeed,
      applicantStream,
      candidateType: input.candidateType,
    },
    sections: responseSections,
  };
}

export type QuestionResultView = {
  questionId: number;
  questionNo: number;
  bodyText: string;
  imageUrl: string | null;
  options: OptionView[];
  passage: PassageView | null;
  selectedKey: string | null;
  correctKey: string;
  status: "correct" | "wrong" | "unanswered" | "ignored";
  marksAwarded: number;
  solutions: SolutionView[];
};

export type SubmitAttemptResponse = {
  paper: {
    id: number;
    unitOrGroup: string;
    sessionLabel: string;
    shiftLabel: string;
    mcqDurationMinutes: number;
    totalMcqMarks: string;
    overallPassMark: string | null;
    institution: {
      slug: string;
      shortCode: string | null;
      logoUrl: string | null;
      nameBn: string;
      nameEn: string;
    };
  };
  applicantStream: AcademicGroup;
  candidateType: CandidateType;
  startedAt: number;
  expiresAt: number;
  submittedAt: number;
  summary: {
    correct: number;
    wrong: number;
    unanswered: number;
    ignored: number;
    answered: number;
    totalServed: number;
    rawScore: number;
    penalty: number;
    netScore: number;
    totalMcqMarks: number;
    overallPassMark: number | null;
    passed: boolean | null;
    percentage: number;
  };
  sections: Array<{
    sectionId: number;
    titleBn: string;
    subjectNameBn: string;
    groupTitleBn: string;
    questionCount: number;
    maxAnswerableCount: number | null;
    marksPerQuestion: string;
    negativeMark: string;
    passMark: string | null;
    correct: number;
    wrong: number;
    unanswered: number;
    ignored: number;
    score: number;
    passedSection: boolean | null;
    questions: QuestionResultView[];
  }>;
};

const submitPaperSelect = {
  id: true,
  status: true,
  unitOrGroup: true,
  sessionLabel: true,
  shiftLabel: true,
  mcqDurationMinutes: true,
  maxAnswerableQuestions: true,
  totalMcqMarks: true,
  overallPassMark: true,
  secondTimerPenalty: true,
  admittedSecondTimerPenalty: true,
  institution: {
    select: { slug: true, shortCode: true, logoUrl: true, nameBn: true, nameEn: true },
  },
  sectionGroups: {
    select: {
      id: true,
      titleBn: true,
      sections: {
        select: {
          id: true,
          titleBn: true,
          maxAnswerableCount: true,
          marksPerQuestion: true,
          negativeMark: true,
          passMark: true,
          subject: { select: { nameBn: true } },
          questions: {
            select: {
              id: true,
              questionNo: true,
              bodyText: true,
              imageUrl: true,
              optionsJson: true,
              correctKey: true,
              updatedAt: true,
              passage: {
                select: { id: true, titleBn: true, contentText: true, imageUrl: true },
              },
              solutions: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  methodType: true,
                  titleBn: true,
                  contentText: true,
                  imageUrl: true,
                  sortOrder: true,
                  isPrimary: true,
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ExamPaperSelect;

function isAttemptPayload(value: unknown): value is AttemptTokenPayload {
  if (!value || typeof value !== "object") {
    return false;
  }
  const payload = value as Partial<AttemptTokenPayload>;
  return (
    payload.v === 1 &&
    typeof payload.paperId === "number" &&
    typeof payload.startedAt === "number" &&
    typeof payload.expiresAt === "number" &&
    typeof payload.shuffleSeed === "string" &&
    typeof payload.applicantStream === "string" &&
    typeof payload.candidateType === "string" &&
    Array.isArray(payload.lockedSections) &&
    payload.lockedSections.every(
      (section) =>
        section &&
        typeof section.sectionId === "number" &&
        Array.isArray(section.questionIds) &&
        section.questionIds.every((id) => typeof id === "number"),
    )
  );
}

export async function submitAttempt(
  paperId: number,
  input: z.infer<typeof submitAttemptSchema>,
): Promise<SubmitAttemptResponse> {
  const decoded = verifySignedPayload<unknown>(input.token, env.EXAM_HMAC_SECRET);
  if (!isAttemptPayload(decoded) || decoded.paperId !== paperId) {
    throw new ApiError(400, "INVALID_TOKEN", "Exam token is invalid");
  }
  const payload = decoded;
  const now = Date.now();
  if (now > payload.expiresAt) {
    throw new ApiError(400, "TOKEN_EXPIRED", "Exam time is over");
  }

  const servedQuestionIds = new Set(payload.lockedSections.flatMap((section) => section.questionIds));
  const answerMap = new Map<number, string>();
  for (const answer of input.answers) {
    if (!servedQuestionIds.has(answer.questionId)) {
      throw new ApiError(400, "INVALID_ANSWER", "Answer refers to a question outside this attempt");
    }
    const key = answer.selectedKey?.trim();
    if (key) {
      answerMap.set(answer.questionId, key);
    } else {
      answerMap.delete(answer.questionId);
    }
  }

  const paper = await prisma.examPaper.findUnique({
    where: { id: paperId },
    select: submitPaperSelect,
  });
  if (!paper) {
    throw new ApiError(404, "PAPER_NOT_FOUND", "Paper was not found");
  }

  const sectionMeta = new Map<
    number,
    {
      groupTitleBn: string;
      section: (typeof paper.sectionGroups)[number]["sections"][number];
    }
  >();
  for (const group of paper.sectionGroups) {
    for (const section of group.sections) {
      sectionMeta.set(section.id, { groupTitleBn: group.titleBn, section });
    }
  }

  const servedSections = payload.lockedSections
    .map((locked) => {
      const meta = sectionMeta.get(locked.sectionId);
      if (!meta) {
        return null;
      }
      const questionMap = new Map(meta.section.questions.map((question) => [question.id, question]));
      return { locked, meta, questionMap };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  for (const [questionId, selectedKey] of answerMap) {
    const question = servedSections
      .map((item) => item.questionMap.get(questionId))
      .find((item) => item !== undefined);
    if (!question) {
      continue;
    }
    const optionKeys = parseOptions(question.optionsJson).map((option) => option.key);
    if (!optionKeys.includes(selectedKey)) {
      throw new ApiError(400, "INVALID_ANSWER", "Selected option key is invalid");
    }
  }

  const paperAnswerCap = paper.maxAnswerableQuestions;
  let paperAnswered = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnanswered = 0;
  let totalIgnored = 0;
  let totalServed = 0;
  let rawScoreThousandths = 0;

  const sections: SubmitAttemptResponse["sections"] = [];

  for (const { locked, meta, questionMap } of servedSections) {
    const section = meta.section;
    const marksPerThousandths = decimalToThousandths(section.marksPerQuestion);
    const negativeThousandths = decimalToThousandths(section.negativeMark);
    const sectionCap = section.maxAnswerableCount ?? Number.POSITIVE_INFINITY;
    let sectionAnswered = 0;
    let sectionScore = 0;
    let sectionCorrect = 0;
    let sectionWrong = 0;
    let sectionUnanswered = 0;
    let sectionIgnored = 0;
    const questionResults: QuestionResultView[] = [];

    for (const questionId of locked.questionIds) {
      const question = questionMap.get(questionId);
      if (!question) {
        continue;
      }
      totalServed += 1;
      const selectedKey = answerMap.get(questionId) ?? null;
      let status: QuestionResultView["status"];
      let deltaThousandths = 0;

      if (!selectedKey) {
        status = "unanswered";
        sectionUnanswered += 1;
        totalUnanswered += 1;
      } else if (sectionAnswered >= sectionCap || paperAnswered >= paperAnswerCap) {
        status = "ignored";
        sectionIgnored += 1;
        totalIgnored += 1;
      } else {
        sectionAnswered += 1;
        paperAnswered += 1;
        if (selectedKey === question.correctKey) {
          status = "correct";
          deltaThousandths = marksPerThousandths;
          sectionCorrect += 1;
          totalCorrect += 1;
        } else {
          status = "wrong";
          deltaThousandths = -negativeThousandths;
          sectionWrong += 1;
          totalWrong += 1;
        }
        sectionScore += deltaThousandths;
        rawScoreThousandths += deltaThousandths;
      }

      questionResults.push({
        questionId: question.id,
        questionNo: question.questionNo,
        bodyText: question.bodyText,
        imageUrl: question.imageUrl,
        options: parseOptions(question.optionsJson),
        passage: mapPassage(question.passage),
        selectedKey,
        correctKey: question.correctKey,
        status,
        marksAwarded: fromThousandths(deltaThousandths),
        solutions: question.solutions.map((solution) => ({
          id: solution.id,
          methodType: solution.methodType,
          titleBn: solution.titleBn,
          contentText: solution.contentText,
          imageUrl: solution.imageUrl,
          sortOrder: solution.sortOrder,
          isPrimary: solution.isPrimary,
        })),
      });
    }

    const passMarkThousandths = section.passMark
      ? decimalToThousandths(section.passMark)
      : null;

    sections.push({
      sectionId: section.id,
      titleBn: section.titleBn,
      subjectNameBn: section.subject.nameBn,
      groupTitleBn: meta.groupTitleBn,
      questionCount: questionResults.length,
      maxAnswerableCount: section.maxAnswerableCount,
      marksPerQuestion: section.marksPerQuestion.toString(),
      negativeMark: section.negativeMark.toString(),
      passMark: section.passMark ? section.passMark.toString() : null,
      correct: sectionCorrect,
      wrong: sectionWrong,
      unanswered: sectionUnanswered,
      ignored: sectionIgnored,
      score: fromThousandths(sectionScore),
      passedSection: passMarkThousandths === null ? null : sectionScore >= passMarkThousandths,
      questions: questionResults,
    });
  }

  let penaltyThousandths = 0;
  if (payload.candidateType === "SECOND_TIMER") {
    penaltyThousandths = decimalToThousandths(paper.secondTimerPenalty);
  } else if (payload.candidateType === "ADMITTED_SECOND_TIMER") {
    penaltyThousandths = decimalToThousandths(paper.admittedSecondTimerPenalty);
  }

  const netThousandths = rawScoreThousandths - penaltyThousandths;
  const totalMarksThousandths = decimalToThousandths(paper.totalMcqMarks);
  const passMarkThousandths = paper.overallPassMark
    ? decimalToThousandths(paper.overallPassMark)
    : null;

  const tokenHash = sha256Hex(input.token);
  const redis = getRedis();
  const lockAcquired = await redis.set(`examing:used:${tokenHash}`, "1", {
    exat: Math.floor(payload.expiresAt / 1000) + 60,
    nx: true,
  });
  if (lockAcquired === null) {
    throw new ApiError(409, "ALREADY_SUBMITTED", "This attempt was already submitted");
  }

  await incrementExamsCompleted().catch(() => undefined);

  const percentage =
    totalMarksThousandths > 0
      ? Math.round((netThousandths / totalMarksThousandths) * 10000) / 100
      : 0;

  return {
    paper: {
      id: paper.id,
      unitOrGroup: paper.unitOrGroup,
      sessionLabel: paper.sessionLabel,
      shiftLabel: paper.shiftLabel,
      mcqDurationMinutes: paper.mcqDurationMinutes,
      totalMcqMarks: paper.totalMcqMarks.toString(),
      overallPassMark: paper.overallPassMark ? paper.overallPassMark.toString() : null,
      institution: paper.institution,
    },
    applicantStream: payload.applicantStream,
    candidateType: payload.candidateType,
    startedAt: payload.startedAt,
    expiresAt: payload.expiresAt,
    submittedAt: now,
    summary: {
      correct: totalCorrect,
      wrong: totalWrong,
      unanswered: totalUnanswered,
      ignored: totalIgnored,
      answered: totalCorrect + totalWrong,
      totalServed,
      rawScore: fromThousandths(rawScoreThousandths),
      penalty: fromThousandths(penaltyThousandths),
      netScore: fromThousandths(netThousandths),
      totalMcqMarks: fromThousandths(totalMarksThousandths),
      overallPassMark: passMarkThousandths === null ? null : fromThousandths(passMarkThousandths),
      passed: passMarkThousandths === null ? null : netThousandths >= passMarkThousandths,
      percentage,
    },
    sections,
  };
}

export const practiceQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(20).default(10),
  sectionId: z.coerce.number().int().positive().optional(),
});

export type PracticePageResponse = {
  paper: {
    id: number;
    unitOrGroup: string;
    sessionLabel: string;
    shiftLabel: string;
    examStage: string;
    language: QuestionLanguage;
    mcqDurationMinutes: number;
    totalMcqMarks: string;
    sourceNoteBn: string | null;
    institution: {
      slug: string;
      shortCode: string | null;
      logoUrl: string | null;
      nameBn: string;
      nameEn: string;
    };
  };
  totalQuestions: number;
  items: Array<{
    id: number;
    questionNo: number;
    bodyText: string;
    imageUrl: string | null;
    options: OptionView[];
    correctKey: string;
    passage: PassageView | null;
    solutions: SolutionView[];
    section: {
      id: number;
      titleBn: string;
      groupTitleBn: string;
      subjectNameBn: string;
      marksPerQuestion: string;
      negativeMark: string;
    };
  }>;
  nextCursor: string | null;
};

const practicePaperSelect = {
  id: true,
  status: true,
  unitOrGroup: true,
  sessionLabel: true,
  shiftLabel: true,
  examStage: true,
  language: true,
  mcqDurationMinutes: true,
  totalMcqMarks: true,
  sourceNoteBn: true,
  institution: {
    select: { slug: true, shortCode: true, logoUrl: true, nameBn: true, nameEn: true },
  },
  sectionGroups: {
    orderBy: { sortOrder: "asc" },
    select: {
      titleBn: true,
      sections: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          titleBn: true,
          marksPerQuestion: true,
          negativeMark: true,
          subject: { select: { nameBn: true } },
          questions: {
            orderBy: { questionNo: "asc" },
            select: {
              id: true,
              questionNo: true,
              bodyText: true,
              imageUrl: true,
              optionsJson: true,
              correctKey: true,
              passage: {
                select: { id: true, titleBn: true, contentText: true, imageUrl: true },
              },
              solutions: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  methodType: true,
                  titleBn: true,
                  contentText: true,
                  imageUrl: true,
                  sortOrder: true,
                  isPrimary: true,
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ExamPaperSelect;

export async function getPracticePage(
  paperId: number,
  query: z.infer<typeof practiceQuerySchema>,
): Promise<PracticePageResponse> {
  const offset = decodeOffsetCursor(query.cursor);
  const paper = await prisma.examPaper.findUnique({
    where: { id: paperId },
    select: practicePaperSelect,
  });
  if (!paper || paper.status !== "PUBLISHED") {
    throw new ApiError(404, "PAPER_NOT_FOUND", "Paper was not found");
  }

  const flattened: PracticePageResponse["items"] = [];
  for (const group of paper.sectionGroups) {
    for (const section of group.sections) {
      if (query.sectionId && section.id !== query.sectionId) {
        continue;
      }
      for (const question of section.questions) {
        flattened.push({
          id: question.id,
          questionNo: question.questionNo,
          bodyText: question.bodyText,
          imageUrl: question.imageUrl,
          options: parseOptions(question.optionsJson),
          correctKey: question.correctKey,
          passage: mapPassage(question.passage),
          solutions: question.solutions.map((solution) => ({
            id: solution.id,
            methodType: solution.methodType,
            titleBn: solution.titleBn,
            contentText: solution.contentText,
            imageUrl: solution.imageUrl,
            sortOrder: solution.sortOrder,
            isPrimary: solution.isPrimary,
          })),
          section: {
            id: section.id,
            titleBn: section.titleBn,
            groupTitleBn: group.titleBn,
            subjectNameBn: section.subject.nameBn,
            marksPerQuestion: section.marksPerQuestion.toString(),
            negativeMark: section.negativeMark.toString(),
          },
        });
      }
    }
  }

  const page = flattened.slice(offset, offset + query.limit);
  const nextCursor =
    offset + query.limit < flattened.length ? encodeOffsetCursor(offset + query.limit) : null;

  return {
    paper: {
      id: paper.id,
      unitOrGroup: paper.unitOrGroup,
      sessionLabel: paper.sessionLabel,
      shiftLabel: paper.shiftLabel,
      examStage: paper.examStage,
      language: paper.language,
      mcqDurationMinutes: paper.mcqDurationMinutes,
      totalMcqMarks: paper.totalMcqMarks.toString(),
      sourceNoteBn: paper.sourceNoteBn,
      institution: paper.institution,
    },
    totalQuestions: flattened.length,
    items: page,
    nextCursor,
  };
}

export type { DecimalLike };
