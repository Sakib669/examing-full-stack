import { ApiError } from "@/lib/api";
import { decodeOffsetCursor, encodeOffsetCursor } from "@/lib/cursor";
import { prisma } from "@/lib/prisma";
import type { AcademicGroup, ExamCategory, InstitutionType, QuestionLanguage } from "@/generated/prisma/enums";

type DecimalLike = { toString(): string };

export type InstitutionCard = {
  id: number;
  slug: string;
  shortCode: string | null;
  logoUrl: string | null;
  nameBn: string;
  nameEn: string;
  category: ExamCategory;
  institutionType: InstitutionType;
  paperCount: number;
  firstSession: string | null;
  lastSession: string | null;
};

export async function listInstitutionCards(category?: ExamCategory): Promise<InstitutionCard[]> {
  const rows = await prisma.institution.findMany({
    where: category ? { category } : undefined,
    select: {
      id: true,
      slug: true,
      shortCode: true,
      logoUrl: true,
      nameBn: true,
      nameEn: true,
      category: true,
      institutionType: true,
      papers: {
        where: { status: "PUBLISHED" },
        select: { sessionLabel: true },
      },
    },
  });

  return rows
    .map((row) => {
      const sessions = row.papers.map((paper) => paper.sessionLabel).sort();
      return {
        id: row.id,
        slug: row.slug,
        shortCode: row.shortCode,
        logoUrl: row.logoUrl,
        nameBn: row.nameBn,
        nameEn: row.nameEn,
        category: row.category,
        institutionType: row.institutionType,
        paperCount: row.papers.length,
        firstSession: sessions[0] ?? null,
        lastSession: sessions[sessions.length - 1] ?? null,
      };
    })
    .sort((a, b) => b.paperCount - a.paperCount || a.id - b.id);
}

const paperSummarySelect = {
  id: true,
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
} as const;

export type PaperSummary = {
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
  viaCluster: { slug: string; nameBn: string; fromSession: string; toSession: string | null } | null;
};

type PaperRow = {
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
  totalMcqMarks: DecimalLike;
  overallPassMark: DecimalLike | null;
  secondTimerPenalty: DecimalLike | null;
  admittedSecondTimerPenalty: DecimalLike | null;
  hasWrittenPartSkipped: boolean;
  sourceNoteBn: string | null;
  institution: PaperSummary["institution"];
};

function mapPaper(row: PaperRow, viaCluster: PaperSummary["viaCluster"]): PaperSummary {
  return {
    id: row.id,
    unitOrGroup: row.unitOrGroup,
    sessionLabel: row.sessionLabel,
    shiftLabel: row.shiftLabel,
    examStage: row.examStage,
    targetGroups: row.targetGroups,
    language: row.language,
    mcqDurationMinutes: row.mcqDurationMinutes,
    totalPrintedQuestions: row.totalPrintedQuestions,
    maxAnswerableQuestions: row.maxAnswerableQuestions,
    totalMcqMarks: row.totalMcqMarks.toString(),
    overallPassMark: row.overallPassMark ? row.overallPassMark.toString() : null,
    secondTimerPenalty: row.secondTimerPenalty ? row.secondTimerPenalty.toString() : null,
    admittedSecondTimerPenalty: row.admittedSecondTimerPenalty
      ? row.admittedSecondTimerPenalty.toString()
      : null,
    hasWrittenPartSkipped: row.hasWrittenPartSkipped,
    sourceNoteBn: row.sourceNoteBn,
    institution: row.institution,
    viaCluster,
  };
}

export type InstitutionTimeline = {
  institution: {
    id: number;
    slug: string;
    shortCode: string | null;
    logoUrl: string | null;
    nameBn: string;
    nameEn: string;
    category: ExamCategory;
    institutionType: InstitutionType;
  };
  memberships: Array<{
    clusterSlug: string;
    clusterNameBn: string;
    fromSession: string;
    toSession: string | null;
  }>;
  papers: PaperSummary[];
  nextCursor: string | null;
  total: number;
};

export async function getInstitutionTimeline(
  slug: string,
  options: { cursor?: string | null; limit?: number } = {},
): Promise<InstitutionTimeline | null> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const offset = decodeOffsetCursor(options.cursor);

  const institution = await prisma.institution.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      shortCode: true,
      logoUrl: true,
      nameBn: true,
      nameEn: true,
      category: true,
      institutionType: true,
      joinedClusters: {
        select: {
          fromSession: true,
          toSession: true,
          cluster: { select: { id: true, slug: true, nameBn: true } },
        },
        orderBy: { fromSession: "asc" },
      },
    },
  });

  if (!institution) {
    return null;
  }

  const papersById = new Map<number, PaperSummary>();

  const ownPapers = await prisma.examPaper.findMany({
    where: { institutionId: institution.id, status: "PUBLISHED" },
    select: paperSummarySelect,
  });
  for (const row of ownPapers) {
    papersById.set(row.id, mapPaper(row, null));
  }

  const clusterQueries = institution.joinedClusters.map(async (membership) => {
    const rows = await prisma.examPaper.findMany({
      where: {
        institutionId: membership.cluster.id,
        status: "PUBLISHED",
        sessionLabel: {
          gte: membership.fromSession,
          ...(membership.toSession ? { lte: membership.toSession } : {}),
        },
      },
      select: paperSummarySelect,
    });
    return {
      membership,
      rows,
    };
  });

  for (const result of await Promise.all(clusterQueries)) {
    for (const row of result.rows) {
      if (papersById.has(row.id)) {
        continue;
      }
      papersById.set(
        row.id,
        mapPaper(row, {
          slug: result.membership.cluster.slug,
          nameBn: result.membership.cluster.nameBn,
          fromSession: result.membership.fromSession,
          toSession: result.membership.toSession,
        }),
      );
    }
  }

  const sorted = [...papersById.values()].sort(
    (a, b) =>
      b.sessionLabel.localeCompare(a.sessionLabel) ||
      a.shiftLabel.localeCompare(b.shiftLabel) ||
      a.unitOrGroup.localeCompare(b.unitOrGroup) ||
      a.id - b.id,
  );

  const page = sorted.slice(offset, offset + limit);
  const nextCursor = offset + limit < sorted.length ? encodeOffsetCursor(offset + limit) : null;

  return {
    institution: {
      id: institution.id,
      slug: institution.slug,
      shortCode: institution.shortCode,
      logoUrl: institution.logoUrl,
      nameBn: institution.nameBn,
      nameEn: institution.nameEn,
      category: institution.category,
      institutionType: institution.institutionType,
    },
    memberships: institution.joinedClusters.map((membership) => ({
      clusterSlug: membership.cluster.slug,
      clusterNameBn: membership.cluster.nameBn,
      fromSession: membership.fromSession,
      toSession: membership.toSession,
    })),
    papers: page,
    nextCursor,
    total: sorted.length,
  };
}

export async function requirePublishedPaperMeta(paperId: number) {
  const paper = await prisma.examPaper.findUnique({
    where: { id: paperId },
    select: {
      ...paperSummarySelect,
      status: true,
      sectionGroups: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          titleBn: true,
          applicantStream: true,
          ruleType: true,
          pickCount: true,
          sortOrder: true,
          sections: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              titleBn: true,
              questionCount: true,
              maxAnswerableCount: true,
              marksPerQuestion: true,
              negativeMark: true,
              passMark: true,
              sortOrder: true,
              subject: { select: { slug: true, nameBn: true, nameEn: true } },
              _count: { select: { questions: true } },
            },
          },
        },
      },
    },
  });

  if (!paper || paper.status !== "PUBLISHED") {
    throw new ApiError(404, "PAPER_NOT_FOUND", "Paper was not found");
  }

  return paper;
}

export type PaperMetaResponse = {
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
    institution: PaperSummary["institution"];
  };
  sectionGroups: Array<{
    id: number;
    titleBn: string;
    applicantStream: AcademicGroup | null;
    ruleType: "MANDATORY" | "ELECTIVE_PICK_N";
    pickCount: number | null;
    sections: Array<{
      id: number;
      titleBn: string;
      subjectNameBn: string;
      questionCount: number;
      maxAnswerableCount: number | null;
      marksPerQuestion: string;
      negativeMark: string;
      passMark: string | null;
    }>;
  }>;
};

export async function getPaperMeta(paperId: number): Promise<PaperMetaResponse> {
  const paper = await requirePublishedPaperMeta(paperId);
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
    sectionGroups: paper.sectionGroups.map((group) => ({
      id: group.id,
      titleBn: group.titleBn,
      applicantStream: group.applicantStream,
      ruleType: group.ruleType,
      pickCount: group.pickCount,
      sections: group.sections.map((section) => ({
        id: section.id,
        titleBn: section.titleBn,
        subjectNameBn: section.subject.nameBn,
        questionCount: section._count.questions,
        maxAnswerableCount: section.maxAnswerableCount,
        marksPerQuestion: section.marksPerQuestion.toString(),
        negativeMark: section.negativeMark.toString(),
        passMark: section.passMark ? section.passMark.toString() : null,
      })),
    })),
  };
}
