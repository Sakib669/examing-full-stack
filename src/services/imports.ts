import { z } from "zod";
import { ApiError } from "@/lib/api";
import { writeAuditLog, type AdminView } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { mediaUrlSchema } from "@/lib/validation";
import { getRedis } from "@/lib/redis";

const optionSchema = z.object({
  key: z.string().trim().min(1).max(12),
  text: z.string().min(1).max(1000),
  imageUrl: mediaUrlSchema.nullable().optional(),
});

const solutionSchema = z.object({
  methodType: z.enum(["STANDARD", "SHORTCUT", "ALTERNATIVE", "CONCEPTUAL"]).default("STANDARD"),
  titleBn: z.string().trim().min(1).max(120),
  contentText: z.string().min(1).max(5000),
  imageUrl: mediaUrlSchema.nullable().optional(),
  isPrimary: z.boolean().optional(),
});

const questionSchema = z.object({
  questionNo: z.number().int().positive(),
  bodyText: z.string().min(1).max(5000),
  imageUrl: mediaUrlSchema.nullable().optional(),
  options: z.array(optionSchema).min(2).max(6),
  correctKey: z.string().trim().min(1).max(12),
  chapterNameBn: z.string().nullable().optional(),
  solutions: z.array(solutionSchema).max(8).default([]),
});

const sectionSchema = z.object({
  subjectSlug: z.string().min(1),
  titleBn: z.string().trim().min(1).max(120),
  questionCount: z.number().int().positive().optional(),
  maxAnswerableCount: z.number().int().positive().nullable().optional(),
  marksPerQuestion: z.number().positive().max(1000).default(1),
  negativeMark: z.number().min(0).max(1000).default(0.25),
  passMark: z.number().nullable().optional(),
  questions: z.array(questionSchema).min(1),
});

const sectionGroupSchema = z.object({
  titleBn: z.string().trim().min(1).max(120),
  applicantStream: z
    .enum(["SCIENCE", "HUMANITIES", "BUSINESS_STUDIES", "INTERDISCIPLINARY"])
    .nullable()
    .optional(),
  ruleType: z.enum(["MANDATORY", "ELECTIVE_PICK_N"]).default("MANDATORY"),
  pickCount: z.number().int().positive().nullable().optional(),
  sections: z.array(sectionSchema).min(1),
});

export const importPaperSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(120),
  institutionSlug: z.string().min(1),
  unitOrGroup: z.string().trim().min(1).max(60),
  sessionLabel: z.string().trim().min(1).max(30),
  shiftLabel: z.string().trim().min(1).max(40).default("Main"),
  examStage: z.string().trim().min(1).max(40).default("MAIN_MCQ"),
  targetGroups: z
    .array(z.enum(["SCIENCE", "HUMANITIES", "BUSINESS_STUDIES", "INTERDISCIPLINARY"]))
    .min(1)
    .default(["SCIENCE"]),
  language: z.enum(["BN", "EN"]).default("BN"),
  mcqDurationMinutes: z.number().int().positive().max(300),
  totalPrintedQuestions: z.number().int().positive(),
  maxAnswerableQuestions: z.number().int().positive(),
  totalMcqMarks: z.number().positive(),
  overallPassMark: z.number().min(0).nullable().optional(),
  secondTimerPenalty: z.number().min(0).nullable().optional(),
  admittedSecondTimerPenalty: z.number().min(0).nullable().optional(),
  hasWrittenPartSkipped: z.boolean().default(false),
  sourceNoteBn: z.string().trim().max(500).nullable().optional(),
  sectionGroups: z.array(sectionGroupSchema).min(1),
});

export type ImportPaperInput = z.infer<typeof importPaperSchema>;

function collectMediaUrls(input: ImportPaperInput): string[] {
  const urls = new Set<string>();
  for (const group of input.sectionGroups) {
    for (const section of group.sections) {
      for (const question of section.questions) {
        if (question.imageUrl) urls.add(question.imageUrl);
        for (const option of question.options) {
          if (option.imageUrl) urls.add(option.imageUrl);
        }
        for (const solution of question.solutions) {
          if (solution.imageUrl) urls.add(solution.imageUrl);
        }
      }
    }
  }
  return [...urls];
}

async function markBatchFailed(batchId: number, error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  await prisma.importBatch
    .update({
      where: { id: batchId },
      data: { status: "FAILED", errorLog: message.slice(0, 2000) },
    })
    .catch(() => undefined);
}

export async function runImport(input: ImportPaperInput, actor: AdminView, request: Request) {
  const existing = await prisma.importBatch.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true, status: true, paperId: true },
  });
  if (existing && existing.status === "COMPLETED") {
    return { batchId: existing.id, paperId: existing.paperId, status: existing.status, replayed: true };
  }

  const questionCount = input.sectionGroups.reduce(
    (sum, group) =>
      sum + group.sections.reduce((sectionSum, section) => sectionSum + section.questions.length, 0),
    0,
  );

  let batchId: number;
  if (existing) {
    batchId = existing.id;
    await prisma.importBatch.update({
      where: { id: batchId },
      data: { status: "PROCESSING", errorLog: null, retryCount: { increment: 1 } },
    });
  } else {
    const created = await prisma.importBatch.create({
      data: {
        idempotencyKey: input.idempotencyKey,
        adminUserId: actor.id,
        status: "PROCESSING",
        totalQuestions: questionCount,
      },
      select: { id: true },
    });
    batchId = created.id;
  }

  try {
    const institution = await prisma.institution.findUnique({
      where: { slug: input.institutionSlug },
      select: { id: true },
    });
    if (!institution) {
      throw new ApiError(400, "INVALID_IMPORT", `Institution ${input.institutionSlug} was not found`);
    }

    const mediaUrls = collectMediaUrls(input);
    const assets =
      mediaUrls.length > 0
        ? await prisma.mediaAsset.findMany({
            where: { url: { in: mediaUrls } },
            select: { url: true, id: true },
          })
        : [];
    const assetByUrl = new Map(assets.map((asset) => [asset.url, asset.id]));

    const paperId = await prisma.$transaction(async (tx) => {
      const paper = await tx.examPaper.create({
        data: {
          institutionId: institution.id,
          unitOrGroup: input.unitOrGroup,
          sessionLabel: input.sessionLabel,
          shiftLabel: input.shiftLabel,
          examStage: input.examStage,
          targetGroups: input.targetGroups,
          language: input.language,
          mcqDurationMinutes: input.mcqDurationMinutes,
          totalPrintedQuestions: input.totalPrintedQuestions,
          maxAnswerableQuestions: input.maxAnswerableQuestions,
          totalMcqMarks: input.totalMcqMarks,
          overallPassMark: input.overallPassMark ?? null,
          secondTimerPenalty: input.secondTimerPenalty ?? null,
          admittedSecondTimerPenalty: input.admittedSecondTimerPenalty ?? null,
          hasWrittenPartSkipped: input.hasWrittenPartSkipped,
          sourceNoteBn: input.sourceNoteBn ?? null,
          status: "DRAFT",
        },
        select: { id: true },
      });

      for (const [groupIndex, group] of input.sectionGroups.entries()) {
        const createdGroup = await tx.examSectionGroup.create({
          data: {
            paperId: paper.id,
            titleBn: group.titleBn,
            applicantStream: group.applicantStream ?? null,
            ruleType: group.ruleType,
            pickCount: group.ruleType === "ELECTIVE_PICK_N" ? (group.pickCount ?? 1) : null,
            sortOrder: groupIndex,
          },
          select: { id: true },
        });

        for (const [sectionIndex, section] of group.sections.entries()) {
          const subject = await tx.subject.findUnique({
            where: { slug: section.subjectSlug },
            select: { id: true },
          });
          if (!subject) {
            throw new ApiError(
              400,
              "INVALID_IMPORT",
              `Subject ${section.subjectSlug} was not found`,
            );
          }

          const createdSection = await tx.examSection.create({
            data: {
              groupId: createdGroup.id,
              subjectId: subject.id,
              titleBn: section.titleBn,
              questionCount: section.questionCount ?? section.questions.length,
              maxAnswerableCount: section.maxAnswerableCount ?? null,
              marksPerQuestion: section.marksPerQuestion,
              negativeMark: section.negativeMark,
              passMark: section.passMark ?? null,
              sortOrder: sectionIndex,
            },
            select: { id: true },
          });

          for (const question of section.questions) {
            const optionKeys = question.options.map((option) => option.key);
            if (new Set(optionKeys).size !== optionKeys.length) {
              throw new ApiError(
                400,
                "INVALID_IMPORT",
                `Duplicate option keys in question ${question.questionNo}`,
              );
            }
            if (!optionKeys.includes(question.correctKey)) {
              throw new ApiError(
                400,
                "INVALID_IMPORT",
                `correctKey is missing from options in question ${question.questionNo}`,
              );
            }

            let chapterId: number | null = null;
            if (question.chapterNameBn) {
              const chapter = await tx.chapter.findFirst({
                where: { subjectId: subject.id, nameBn: question.chapterNameBn },
                select: { id: true },
              });
              if (!chapter) {
                throw new ApiError(
                  400,
                  "INVALID_IMPORT",
                  `Chapter ${question.chapterNameBn} was not found for subject ${section.subjectSlug}`,
                );
              }
              chapterId = chapter.id;
            }

            const createdQuestion = await tx.question.create({
              data: {
                sectionId: createdSection.id,
                subjectId: subject.id,
                chapterId,
                questionNo: question.questionNo,
                bodyText: question.bodyText,
                imageUrl: question.imageUrl ?? null,
                optionsJson: question.options.map((option) => ({
                  key: option.key,
                  text: option.text,
                  imageUrl: option.imageUrl ?? null,
                })),
                correctKey: question.correctKey,
              },
              select: { id: true },
            });

            for (const [solutionIndex, solution] of question.solutions.entries()) {
              await tx.questionSolution.create({
                data: {
                  questionId: createdQuestion.id,
                  methodType: solution.methodType,
                  titleBn: solution.titleBn,
                  contentText: solution.contentText,
                  imageUrl: solution.imageUrl ?? null,
                  sortOrder: solutionIndex,
                  isPrimary: solution.isPrimary ?? solutionIndex === 0,
                },
              });
            }
          }
        }
      }

      if (mediaUrls.length > 0) {
        const attachedIds = mediaUrls
          .map((url) => assetByUrl.get(url))
          .filter((id): id is number => typeof id === "number");
        if (attachedIds.length > 0) {
          await tx.mediaAsset.updateMany({
            where: { id: { in: attachedIds } },
            data: { status: "ATTACHED", attachedAt: new Date(), batchId },
          });
        }
      }

      await tx.importBatch.update({
        where: { id: batchId },
        data: { status: "COMPLETED", paperId: paper.id, totalQuestions: questionCount },
      });

      return paper.id;
    });

    await writeAuditLog({
      adminUserId: actor.id,
      action: "BULK_IMPORT",
      targetType: "ExamPaper",
      targetId: paperId,
      afterJson: {
        batchId,
        idempotencyKey: input.idempotencyKey,
        unitOrGroup: input.unitOrGroup,
        sessionLabel: input.sessionLabel,
        questionCount,
      },
      request,
    });

    return { batchId, paperId, status: "COMPLETED" as const, replayed: false };
  } catch (error) {
    await markBatchFailed(batchId, error);
    throw error;
  }
}

export async function listImportBatches() {
  return prisma.importBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      idempotencyKey: true,
      adminUserId: true,
      paperId: true,
      status: true,
      totalQuestions: true,
      retryCount: true,
      errorLog: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { assets: true } },
    },
  });
}

export async function invalidatePaperAnswerCache(paperId: number): Promise<void> {
  await getRedis().del(`examing:keys:${paperId}`).catch(() => 0);
}
