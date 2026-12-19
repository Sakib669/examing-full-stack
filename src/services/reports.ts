import { z } from "zod";
import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const createReportSchema = z.object({
  questionId: z.number().int().positive(),
  issueType: z.enum(["WRONG_ANSWER", "TYPO", "BROKEN_IMAGE", "WRONG_CHAPTER"]),
  note: z.string().trim().max(500).optional(),
});

export async function createReport(input: z.infer<typeof createReportSchema>) {
  const question = await prisma.question.findUnique({
    where: { id: input.questionId },
    select: { id: true },
  });
  if (!question) {
    throw new ApiError(404, "QUESTION_NOT_FOUND", "Question was not found");
  }
  const report = await prisma.questionReport.create({
    data: {
      questionId: input.questionId,
      issueType: input.issueType,
      note: input.note && input.note.length > 0 ? input.note : null,
    },
    select: { id: true, questionId: true, issueType: true, status: true, createdAt: true },
  });
  return report;
}
