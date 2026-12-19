import { z } from "zod";
import { ApiError } from "@/lib/api";
import {
  createAdminSessionToken,
  hasPermission,
  toAdminView,
  writeAuditLog,
  type AdminView,
} from "@/lib/admin-auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { mediaUrlSchema } from "@/lib/validation";
import { getRedis } from "@/lib/redis";

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(200),
});

export const adminRoleSchema = z.enum(["SUPER_ADMIN", "EDITOR", "VIEWER"]);

export const teamCreateSchema = z.object({
  email: z.string().trim().email().max(254),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(200),
  role: adminRoleSchema.default("EDITOR"),
  canRead: z.boolean().default(true),
  canWrite: z.boolean().default(false),
  canDelete: z.boolean().default(false),
});

export const teamUpdateSchema = z.object({
  adminId: z.number().int().positive(),
  role: adminRoleSchema.optional(),
  canRead: z.boolean().optional(),
  canWrite: z.boolean().optional(),
  canDelete: z.boolean().optional(),
  isSuspended: z.boolean().optional(),
});

const safeAdminSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  canRead: true,
  canWrite: true,
  canDelete: true,
  isSuspended: true,
  sessionVersion: true,
} as const;

const dummyPasswordHash = hashPassword("examing-dummy-password");

export async function loginAdmin(input: z.infer<typeof loginSchema>, request: Request) {
  const email = input.email.toLowerCase();
  const user = await prisma.adminUser.findUnique({ where: { email } });
  const passwordOk = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyPassword(await dummyPasswordHash, input.password);

  if (!user || !passwordOk) {
    await writeAuditLog({
      adminUserId: user?.id ?? null,
      action: "LOGIN_FAILED",
      afterJson: { email },
      request,
    });
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  if (user.isSuspended) {
    await writeAuditLog({
      adminUserId: user.id,
      action: "LOGIN_FAILED",
      afterJson: { reason: "suspended" },
      request,
    });
    throw new ApiError(403, "ACCOUNT_SUSPENDED", "This account is suspended");
  }

  await writeAuditLog({
    adminUserId: user.id,
    action: "LOGIN_SUCCESS",
    request,
  });

  const token = createAdminSessionToken(user);
  return {
    token,
    admin: toAdminView(user),
  };
}

export async function listTeamMembers(): Promise<AdminView[]> {
  const users = await prisma.adminUser.findMany({
    select: safeAdminSelect,
    orderBy: { id: "asc" },
  });
  return users.map(toAdminView);
}

export async function createTeamMember(
  input: z.infer<typeof teamCreateSchema>,
  actor: AdminView,
  request: Request,
): Promise<AdminView> {
  const email = input.email.toLowerCase();
  const existing = await prisma.adminUser.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new ApiError(409, "EMAIL_IN_USE", "An admin with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);
  const created = await prisma.adminUser.create({
    data: {
      email,
      name: input.name.trim(),
      passwordHash,
      role: input.role,
      canRead: input.canRead,
      canWrite: input.canWrite,
      canDelete: input.canDelete,
    },
    select: safeAdminSelect,
  });

  await writeAuditLog({
    adminUserId: actor.id,
    action: "CREATE",
    targetType: "AdminUser",
    targetId: created.id,
    afterJson: toAdminView(created),
    request,
  });

  return toAdminView(created);
}

export async function updateTeamMember(
  input: z.infer<typeof teamUpdateSchema>,
  actor: AdminView,
  request: Request,
): Promise<AdminView> {
  const target = await prisma.adminUser.findUnique({
    where: { id: input.adminId },
    select: safeAdminSelect,
  });
  if (!target) {
    throw new ApiError(404, "ADMIN_NOT_FOUND", "Admin account was not found");
  }

  if (
    target.id === actor.id &&
    (input.isSuspended === true || (input.role !== undefined && input.role !== "SUPER_ADMIN"))
  ) {
    throw new ApiError(400, "SELF_LOCKOUT", "You cannot suspend or demote your own account");
  }

  const data: {
    role?: z.infer<typeof adminRoleSchema>;
    canRead?: boolean;
    canWrite?: boolean;
    canDelete?: boolean;
    isSuspended?: boolean;
    sessionVersion: number;
  } = {
    sessionVersion: target.sessionVersion + 1,
  };
  if (input.role !== undefined) data.role = input.role;
  if (input.canRead !== undefined) data.canRead = input.canRead;
  if (input.canWrite !== undefined) data.canWrite = input.canWrite;
  if (input.canDelete !== undefined) data.canDelete = input.canDelete;
  if (input.isSuspended !== undefined) data.isSuspended = input.isSuspended;

  const updated = await prisma.adminUser.update({
    where: { id: target.id },
    data,
    select: safeAdminSelect,
  });

  await getRedis().del(`examing:admin:auth:${target.id}`).catch(() => 0);

  await writeAuditLog({
    adminUserId: actor.id,
    action: "PERMISSION_CHANGED",
    targetType: "AdminUser",
    targetId: target.id,
    beforeJson: toAdminView(target),
    afterJson: toAdminView(updated),
    request,
  });

  return toAdminView(updated);
}

export const auditLogQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  adminUserId: z.coerce.number().int().positive().optional(),
});

export async function listAuditLogs(query: z.infer<typeof auditLogQuerySchema>) {
  const rows = await prisma.adminAuditLog.findMany({
    where: query.adminUserId ? { adminUserId: query.adminUserId } : undefined,
    orderBy: { createdAt: "desc" },
    take: query.limit,
    select: {
      id: true,
      adminUserId: true,
      action: true,
      targetType: true,
      targetId: true,
      beforeJson: true,
      afterJson: true,
      ipAddress: true,
      approxLocation: true,
      deviceLabel: true,
      createdAt: true,
      adminUser: { select: { email: true, name: true } },
    },
  });
  return rows;
}

export const questionUpdateSchema = z.object({
  bodyText: z.string().min(1).max(5000),
  imageUrl: mediaUrlSchema.nullable().optional(),
  options: z
    .array(
      z.object({
        key: z.string().min(1).max(12),
        text: z.string().min(1).max(1000),
        imageUrl: mediaUrlSchema.nullable().optional(),
      }),
    )
    .min(2)
    .max(6),
  correctKey: z.string().min(1).max(12),
  chapterId: z.number().int().positive().nullable().optional(),
  editReason: z.string().trim().max(300).optional(),
  solutions: z
    .array(
      z.object({
        methodType: z.enum(["STANDARD", "SHORTCUT", "ALTERNATIVE", "CONCEPTUAL"]).default("STANDARD"),
        titleBn: z.string().trim().min(1).max(120),
        contentText: z.string().min(1).max(5000),
        imageUrl: mediaUrlSchema.nullable().optional(),
        isPrimary: z.boolean().optional(),
      }),
    )
    .max(8)
    .optional(),
});

export async function getQuestionForAdmin(questionId: number) {
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      sectionId: true,
      subjectId: true,
      chapterId: true,
      questionNo: true,
      bodyText: true,
      imageUrl: true,
      optionsJson: true,
      correctKey: true,
      updatedAt: true,
      subject: { select: { id: true, nameBn: true } },
      section: {
        select: {
          titleBn: true,
          group: {
            select: {
              paperId: true,
              paper: {
                select: {
                  unitOrGroup: true,
                  sessionLabel: true,
                  institution: { select: { nameBn: true } },
                },
              },
            },
          },
        },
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
  });
  if (!question) {
    throw new ApiError(404, "QUESTION_NOT_FOUND", "Question was not found");
  }
  const chapters = await prisma.chapter.findMany({
    where: { subjectId: question.subjectId },
    orderBy: { orderNo: "asc" },
    select: { id: true, nameBn: true, orderNo: true },
  });
  return { ...question, chapters };
}

export async function updateQuestion(
  questionId: number,
  input: z.infer<typeof questionUpdateSchema>,
  actor: AdminView,
  request: Request,
) {
  const optionKeys = input.options.map((option) => option.key);
  if (new Set(optionKeys).size !== optionKeys.length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Option keys must be unique");
  }
  if (!optionKeys.includes(input.correctKey)) {
    throw new ApiError(400, "VALIDATION_ERROR", "correctKey must match one of the options");
  }

  const existing = await prisma.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      sectionId: true,
      subjectId: true,
      chapterId: true,
      questionNo: true,
      bodyText: true,
      imageUrl: true,
      optionsJson: true,
      correctKey: true,
      updatedAt: true,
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
      section: { select: { group: { select: { paperId: true } } } },
    },
  });
  if (!existing) {
    throw new ApiError(404, "QUESTION_NOT_FOUND", "Question was not found");
  }

  if (input.chapterId !== undefined && input.chapterId !== null) {
    const chapter = await prisma.chapter.findUnique({
      where: { id: input.chapterId },
      select: { subjectId: true },
    });
    if (!chapter || chapter.subjectId !== existing.subjectId) {
      throw new ApiError(400, "INVALID_CHAPTER", "Chapter does not belong to this subject");
    }
  }

  const paperId = existing.section.group.paperId;
  const nextOptions = input.options.map((option) => ({
    key: option.key,
    text: option.text,
    imageUrl: option.imageUrl ?? null,
  }));

  const updated = await prisma.$transaction(async (tx) => {
    await tx.questionRevision.create({
      data: {
        questionId: existing.id,
        prevBodyText: existing.bodyText,
        prevCorrectKey: existing.correctKey,
        prevSolutionsJson: existing.solutions,
        editReason: input.editReason ?? null,
      },
    });

    const question = await tx.question.update({
      where: { id: existing.id },
      data: {
        bodyText: input.bodyText,
        imageUrl: input.imageUrl === undefined ? existing.imageUrl : input.imageUrl,
        optionsJson: nextOptions,
        correctKey: input.correctKey,
        chapterId: input.chapterId === undefined ? existing.chapterId : input.chapterId,
      },
    });

    if (input.solutions !== undefined) {
      await tx.questionSolution.deleteMany({ where: { questionId: existing.id } });
      for (const [index, solution] of input.solutions.entries()) {
        await tx.questionSolution.create({
          data: {
            questionId: existing.id,
            methodType: solution.methodType,
            titleBn: solution.titleBn,
            contentText: solution.contentText,
            imageUrl: solution.imageUrl ?? null,
            sortOrder: index,
            isPrimary: solution.isPrimary ?? index === 0,
          },
        });
      }
    }

    await tx.questionReport.updateMany({
      where: { questionId: existing.id, status: "OPEN" },
      data: { status: "RESOLVED" },
    });
    await tx.examPaper.update({
      where: { id: paperId },
      data: { version: { increment: 1 } },
    });
    return tx.question.findUnique({
      where: { id: existing.id },
      select: {
        id: true,
        sectionId: true,
        subjectId: true,
        chapterId: true,
        questionNo: true,
        bodyText: true,
        imageUrl: true,
        optionsJson: true,
        correctKey: true,
        updatedAt: true,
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
    });
  });

  await getRedis().del(`examing:keys:${paperId}`).catch(() => 0);

  await writeAuditLog({
    adminUserId: actor.id,
    action: "UPDATE",
    targetType: "Question",
    targetId: existing.id,
    beforeJson: {
      bodyText: existing.bodyText,
      imageUrl: existing.imageUrl,
      optionsJson: existing.optionsJson,
      correctKey: existing.correctKey,
      chapterId: existing.chapterId,
      solutions: existing.solutions,
    },
    afterJson: {
      bodyText: updated?.bodyText,
      imageUrl: updated?.imageUrl,
      optionsJson: updated?.optionsJson,
      correctKey: updated?.correctKey,
      chapterId: updated?.chapterId,
      solutions: updated?.solutions,
    },
    request,
  });

  return updated;
}

const publishPaperSelect = {
  id: true,
  status: true,
  version: true,
  unitOrGroup: true,
  sessionLabel: true,
  shiftLabel: true,
  institutionId: true,
  sectionGroups: {
    select: {
      sections: {
        select: {
          _count: { select: { questions: true } },
        },
      },
    },
  },
} as const;

export async function listAdminPapers() {
  const rows = await prisma.examPaper.findMany({
    select: {
      id: true,
      status: true,
      version: true,
      unitOrGroup: true,
      sessionLabel: true,
      shiftLabel: true,
      examStage: true,
      totalPrintedQuestions: true,
      maxAnswerableQuestions: true,
      updatedAt: true,
      institution: { select: { slug: true, nameBn: true, shortCode: true } },
      sectionGroups: {
        select: {
          sections: {
            select: {
              _count: { select: { questions: true } },
            },
          },
        },
      },
    },
    orderBy: [{ status: "asc" }, { id: "desc" }],
    take: 200,
  });
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    version: row.version,
    unitOrGroup: row.unitOrGroup,
    sessionLabel: row.sessionLabel,
    shiftLabel: row.shiftLabel,
    examStage: row.examStage,
    totalPrintedQuestions: row.totalPrintedQuestions,
    maxAnswerableQuestions: row.maxAnswerableQuestions,
    updatedAt: row.updatedAt,
    institution: row.institution,
    questionCount: row.sectionGroups.reduce(
      (sum, group) =>
        sum + group.sections.reduce((groupSum, section) => groupSum + section._count.questions, 0),
      0,
    ),
  }));
}

export async function publishPaper(paperId: number, actor: AdminView, request: Request) {
  const paper = await prisma.examPaper.findUnique({
    where: { id: paperId },
    select: publishPaperSelect,
  });
  if (!paper) {
    throw new ApiError(404, "PAPER_NOT_FOUND", "Paper was not found");
  }
  const questionCount = paper.sectionGroups.reduce(
    (sum, group) =>
      sum + group.sections.reduce((groupSum, section) => groupSum + section._count.questions, 0),
    0,
  );
  if (paper.status === "PUBLISHED") {
    return { id: paper.id, status: paper.status, version: paper.version, questionCount };
  }
  if (questionCount === 0) {
    throw new ApiError(400, "EMPTY_PAPER", "Add at least one question before publishing");
  }

  const updated = await prisma.examPaper.update({
    where: { id: paper.id },
    data: { status: "PUBLISHED", version: { increment: 1 } },
    select: { id: true, status: true, version: true },
  });

  await getRedis().del(`examing:keys:${paper.id}`).catch(() => 0);

  await writeAuditLog({
    adminUserId: actor.id,
    action: "UPDATE",
    targetType: "ExamPaper",
    targetId: paper.id,
    beforeJson: { status: paper.status, version: paper.version },
    afterJson: { status: updated.status, version: updated.version },
    request,
  });

  return { ...updated, questionCount };
}

export const reportStatusSchema = z.enum(["OPEN", "RESOLVED", "DISMISSED"]);

export async function listReports(status?: z.infer<typeof reportStatusSchema>) {
  return prisma.questionReport.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      questionId: true,
      issueType: true,
      note: true,
      status: true,
      createdAt: true,
      question: {
        select: {
          id: true,
          questionNo: true,
          bodyText: true,
          correctKey: true,
          subject: { select: { nameBn: true } },
          section: {
            select: {
              id: true,
              titleBn: true,
              group: { select: { paperId: true, titleBn: true } },
            },
          },
        },
      },
    },
  });
}

export async function updateReport(
  reportId: number,
  status: z.infer<typeof reportStatusSchema>,
  actor: AdminView,
  request: Request,
) {
  const existing = await prisma.questionReport.findUnique({
    where: { id: reportId },
    select: { id: true, questionId: true, status: true },
  });
  if (!existing) {
    throw new ApiError(404, "REPORT_NOT_FOUND", "Report was not found");
  }
  if (!hasPermission(actor, "write")) {
    throw new ApiError(403, "FORBIDDEN", "Write permission is required");
  }
  const updated = await prisma.questionReport.update({
    where: { id: existing.id },
    data: { status },
    select: { id: true, questionId: true, status: true },
  });
  await writeAuditLog({
    adminUserId: actor.id,
    action: "UPDATE",
    targetType: "QuestionReport",
    targetId: existing.id,
    beforeJson: { status: existing.status },
    afterJson: { status: updated.status },
    request,
  });
  return updated;
}
