import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type AcademicGroup, type QuestionLanguage, type SectionRuleType, type SolutionMethodType } from "../src/generated/prisma/client";
import { getRedis } from "../src/lib/redis";

type OptionInput = { key: string; text: string; imageUrl?: string | null };
type SolutionInput = {
  methodType: SolutionMethodType;
  titleBn: string;
  contentText: string;
  imageUrl?: string | null;
  isPrimary?: boolean;
};
type QuestionInput = {
  questionNo: number;
  bodyText: string;
  imageUrl?: string | null;
  options: OptionInput[];
  correctKey: string;
  solutions: SolutionInput[];
};
type SectionInput = {
  subjectSlug: string;
  titleBn: string;
  questionCount?: number;
  maxAnswerableCount?: number | null;
  marksPerQuestion: number;
  negativeMark: number;
  passMark?: number | null;
  questions: QuestionInput[];
};
type SectionGroupInput = {
  titleBn: string;
  applicantStream?: AcademicGroup | null;
  ruleType: SectionRuleType;
  pickCount?: number | null;
  sections: SectionInput[];
};
type PaperInput = {
  sessionLabel: string;
  unitOrGroup: string;
  shiftLabel?: string;
  examStage?: string;
  targetGroups?: AcademicGroup[];
  language?: QuestionLanguage;
  mcqDurationMinutes: number;
  totalPrintedQuestions: number;
  maxAnswerableQuestions: number;
  totalMcqMarks: number;
  overallPassMark?: number | null;
  secondTimerPenalty?: number | null;
  admittedSecondTimerPenalty?: number | null;
  hasWrittenPartSkipped?: boolean;
  sourceNoteBn?: string | null;
  sectionGroups: SectionGroupInput[];
};

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is required (set in .env).");
  process.exit(1);
}

const args = process.argv.slice(2);
const dirIdx = args.indexOf("--dir");
const inputDir = dirIdx >= 0 ? args[dirIdx + 1] : "";
if (!inputDir || !fs.existsSync(inputDir)) {
  console.error("Usage: bun scripts/import-du-bank.ts --dir <path-to-validated-json-dir>");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const PUBLIC_ROOT = path.resolve(process.cwd(), "public");

function collectMediaUrls(paper: PaperInput): string[] {
  const urls = new Set<string>();
  for (const group of paper.sectionGroups) {
    for (const section of group.sections) {
      for (const q of section.questions) {
        if (q.imageUrl) urls.add(q.imageUrl);
        for (const o of q.options) if (o.imageUrl) urls.add(o.imageUrl);
        for (const s of q.solutions) if (s.imageUrl) urls.add(s.imageUrl);
      }
    }
  }
  return [...urls];
}

async function registerMediaAssets(tx: Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">, urls: string[], batchId: number) {
  for (const url of urls) {
    if (!url.startsWith("/uploads/")) continue;
    const rel = url.slice(1);
    const fullPath = path.join(PUBLIC_ROOT, rel);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing media file on disk: ${fullPath}`);
    }
    const buf = fs.readFileSync(fullPath);
    const sha256Hash = crypto.createHash("sha256").update(buf).digest("hex");
    const storageKey = rel.replace(/^uploads\//, "");
    await tx.mediaAsset.upsert({
      where: { sha256Hash },
      update: { status: "ATTACHED", attachedAt: new Date(), batchId, url, storageKey },
      create: { sha256Hash, url, storageKey, batchId, status: "ATTACHED", attachedAt: new Date() },
    });
  }
}

async function importPaper(paper: PaperInput, institutionId: number, adminUserId: number, subjectIdBySlug: Map<string, number>) {
  const shiftLabel = paper.shiftLabel ?? "Main";
  const mediaUrls = collectMediaUrls(paper);
  const totalQuestions = paper.sectionGroups.reduce(
    (sum, g) => sum + g.sections.reduce((s, sec) => s + sec.questions.length, 0),
    0,
  );
  const idempotencyKey = `du-ka-${paper.sessionLabel}-${shiftLabel}-v1`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

  const existingPaper = await prisma.examPaper.findUnique({
    where: {
      institutionId_unitOrGroup_sessionLabel_shiftLabel: {
        institutionId,
        unitOrGroup: paper.unitOrGroup,
        sessionLabel: paper.sessionLabel,
        shiftLabel,
      },
    },
    include: {
      sectionGroups: {
        orderBy: { sortOrder: "asc" },
        include: { sections: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });

  const batch = await prisma.importBatch.upsert({
    where: { idempotencyKey },
    update: { status: "PROCESSING", totalQuestions, errorLog: null },
    create: {
      idempotencyKey,
      adminUserId,
      status: "PROCESSING",
      totalQuestions,
    },
    select: { id: true },
  });

  const paperId = await prisma.$transaction(
    async (tx) => {
      let targetPaperId: number;
      if (existingPaper) {
        await tx.examPaper.update({
          where: { id: existingPaper.id },
          data: {
            examStage: paper.examStage ?? "MAIN_MCQ",
            targetGroups: paper.targetGroups ?? ["SCIENCE"],
            language: paper.language ?? "BN",
            mcqDurationMinutes: paper.mcqDurationMinutes,
            totalPrintedQuestions: paper.totalPrintedQuestions,
            maxAnswerableQuestions: paper.maxAnswerableQuestions,
            totalMcqMarks: paper.totalMcqMarks,
            overallPassMark: paper.overallPassMark ?? null,
            secondTimerPenalty: paper.secondTimerPenalty ?? null,
            admittedSecondTimerPenalty: paper.admittedSecondTimerPenalty ?? null,
            hasWrittenPartSkipped: paper.hasWrittenPartSkipped ?? true,
            sourceNoteBn: paper.sourceNoteBn ?? null,
            status: "PUBLISHED",
            version: { increment: 1 },
          },
        });
        targetPaperId = existingPaper.id;

        // Preserve existing section IDs (critical for paper_id=1 tests!) when section subjects match.
        const existingSectionBySubjectId = new Map<number, number>();
        for (const grp of existingPaper.sectionGroups) {
          for (const sec of grp.sections) {
            existingSectionBySubjectId.set(sec.subjectId, sec.id);
          }
        }

        const incomingSubjectIds = new Set<number>();
        for (const grp of paper.sectionGroups) {
          for (const sec of grp.sections) {
            const sid = subjectIdBySlug.get(sec.subjectSlug);
            if (!sid) throw new Error(`Unknown subjectSlug: ${sec.subjectSlug}`);
            incomingSubjectIds.add(sid);
          }
        }
        const canReuseSections =
          incomingSubjectIds.size === existingSectionBySubjectId.size &&
          [...incomingSubjectIds].every((id) => existingSectionBySubjectId.has(id));

        if (canReuseSections) {
          for (const grp of paper.sectionGroups) {
            for (const sec of grp.sections) {
              const sid = subjectIdBySlug.get(sec.subjectSlug)!;
              const secId = existingSectionBySubjectId.get(sid)!;
              await tx.examSection.update({
                where: { id: secId },
                data: {
                  titleBn: sec.titleBn,
                  questionCount: sec.questionCount ?? sec.questions.length,
                  maxAnswerableCount: sec.maxAnswerableCount ?? null,
                  marksPerQuestion: sec.marksPerQuestion,
                  negativeMark: sec.negativeMark,
                  passMark: sec.passMark ?? null,
                },
              });
              await tx.question.deleteMany({ where: { sectionId: secId } });
              for (const q of sec.questions) {
                const createdQ = await tx.question.create({
                  data: {
                    sectionId: secId,
                    subjectId: sid,
                    questionNo: q.questionNo,
                    bodyText: q.bodyText,
                    imageUrl: q.imageUrl ?? null,
                    optionsJson: q.options.map((o) => ({
                      key: o.key,
                      text: o.text,
                      imageUrl: o.imageUrl ?? null,
                    })),
                    correctKey: q.correctKey,
                  },
                  select: { id: true },
                });
                for (const [solIdx, sol] of q.solutions.entries()) {
                  await tx.questionSolution.create({
                    data: {
                      questionId: createdQ.id,
                      methodType: sol.methodType,
                      titleBn: sol.titleBn,
                      contentText: sol.contentText,
                      imageUrl: sol.imageUrl ?? null,
                      sortOrder: solIdx,
                      isPrimary: sol.isPrimary ?? solIdx === 0,
                    },
                  });
                }
              }
            }
          }
        } else {
          await tx.examSectionGroup.deleteMany({ where: { paperId: existingPaper.id } });
          for (const [gi, grp] of paper.sectionGroups.entries()) {
            const createdGroup = await tx.examSectionGroup.create({
              data: {
                paperId: existingPaper.id,
                titleBn: grp.titleBn,
                applicantStream: grp.applicantStream ?? null,
                ruleType: grp.ruleType,
                pickCount: grp.ruleType === "ELECTIVE_PICK_N" ? (grp.pickCount ?? 1) : null,
                sortOrder: gi,
              },
              select: { id: true },
            });
            for (const [si, sec] of grp.sections.entries()) {
              const sid = subjectIdBySlug.get(sec.subjectSlug);
              if (!sid) throw new Error(`Unknown subjectSlug: ${sec.subjectSlug}`);
              const createdSec = await tx.examSection.create({
                data: {
                  groupId: createdGroup.id,
                  subjectId: sid,
                  titleBn: sec.titleBn,
                  questionCount: sec.questionCount ?? sec.questions.length,
                  maxAnswerableCount: sec.maxAnswerableCount ?? null,
                  marksPerQuestion: sec.marksPerQuestion,
                  negativeMark: sec.negativeMark,
                  passMark: sec.passMark ?? null,
                  sortOrder: si,
                },
                select: { id: true },
              });
              for (const q of sec.questions) {
                const createdQ = await tx.question.create({
                  data: {
                    sectionId: createdSec.id,
                    subjectId: sid,
                    questionNo: q.questionNo,
                    bodyText: q.bodyText,
                    imageUrl: q.imageUrl ?? null,
                    optionsJson: q.options.map((o) => ({
                      key: o.key,
                      text: o.text,
                      imageUrl: o.imageUrl ?? null,
                    })),
                    correctKey: q.correctKey,
                  },
                  select: { id: true },
                });
                for (const [solIdx, sol] of q.solutions.entries()) {
                  await tx.questionSolution.create({
                    data: {
                      questionId: createdQ.id,
                      methodType: sol.methodType,
                      titleBn: sol.titleBn,
                      contentText: sol.contentText,
                      imageUrl: sol.imageUrl ?? null,
                      sortOrder: solIdx,
                      isPrimary: sol.isPrimary ?? solIdx === 0,
                    },
                  });
                }
              }
            }
          }
        }
      } else {
        const createdPaper = await tx.examPaper.create({
          data: {
            institutionId,
            unitOrGroup: paper.unitOrGroup,
            sessionLabel: paper.sessionLabel,
            shiftLabel,
            examStage: paper.examStage ?? "MAIN_MCQ",
            targetGroups: paper.targetGroups ?? ["SCIENCE"],
            language: paper.language ?? "BN",
            mcqDurationMinutes: paper.mcqDurationMinutes,
            totalPrintedQuestions: paper.totalPrintedQuestions,
            maxAnswerableQuestions: paper.maxAnswerableQuestions,
            totalMcqMarks: paper.totalMcqMarks,
            overallPassMark: paper.overallPassMark ?? null,
            secondTimerPenalty: paper.secondTimerPenalty ?? null,
            admittedSecondTimerPenalty: paper.admittedSecondTimerPenalty ?? null,
            hasWrittenPartSkipped: paper.hasWrittenPartSkipped ?? true,
            sourceNoteBn: paper.sourceNoteBn ?? null,
            status: "PUBLISHED",
          },
          select: { id: true },
        });
        targetPaperId = createdPaper.id;
        for (const [gi, grp] of paper.sectionGroups.entries()) {
          const createdGroup = await tx.examSectionGroup.create({
            data: {
              paperId: createdPaper.id,
              titleBn: grp.titleBn,
              applicantStream: grp.applicantStream ?? null,
              ruleType: grp.ruleType,
              pickCount: grp.ruleType === "ELECTIVE_PICK_N" ? (grp.pickCount ?? 1) : null,
              sortOrder: gi,
            },
            select: { id: true },
          });
          for (const [si, sec] of grp.sections.entries()) {
            const sid = subjectIdBySlug.get(sec.subjectSlug);
            if (!sid) throw new Error(`Unknown subjectSlug: ${sec.subjectSlug}`);
            const createdSec = await tx.examSection.create({
              data: {
                groupId: createdGroup.id,
                subjectId: sid,
                titleBn: sec.titleBn,
                questionCount: sec.questionCount ?? sec.questions.length,
                maxAnswerableCount: sec.maxAnswerableCount ?? null,
                marksPerQuestion: sec.marksPerQuestion,
                negativeMark: sec.negativeMark,
                passMark: sec.passMark ?? null,
                sortOrder: si,
              },
              select: { id: true },
            });
            for (const q of sec.questions) {
              const createdQ = await tx.question.create({
                data: {
                  sectionId: createdSec.id,
                  subjectId: sid,
                  questionNo: q.questionNo,
                  bodyText: q.bodyText,
                  imageUrl: q.imageUrl ?? null,
                  optionsJson: q.options.map((o) => ({
                    key: o.key,
                    text: o.text,
                    imageUrl: o.imageUrl ?? null,
                  })),
                  correctKey: q.correctKey,
                },
                select: { id: true },
              });
              for (const [solIdx, sol] of q.solutions.entries()) {
                await tx.questionSolution.create({
                  data: {
                    questionId: createdQ.id,
                    methodType: sol.methodType,
                    titleBn: sol.titleBn,
                    contentText: sol.contentText,
                    imageUrl: sol.imageUrl ?? null,
                    sortOrder: solIdx,
                    isPrimary: sol.isPrimary ?? solIdx === 0,
                  },
                });
              }
            }
          }
        }
      }

      if (mediaUrls.length > 0) {
        await registerMediaAssets(tx, mediaUrls, batch.id);
      }
      await tx.importBatch.update({
        where: { id: batch.id },
        data: { status: "COMPLETED", paperId: targetPaperId, totalQuestions, errorLog: null },
      });
      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: "BULK_IMPORT",
          targetType: "ExamPaper",
          targetId: targetPaperId,
          afterJson: {
            idempotencyKey,
            sessionLabel: paper.sessionLabel,
            totalQuestions,
            images: mediaUrls.length,
          },
        },
      });
      return targetPaperId;
    },
    { timeout: 60000 },
  );

  await getRedis().del(`examing:keys:${paperId}`).catch(() => 0);
  console.log(`IMPORTED DU ${paper.sessionLabel} -> paperId=${paperId}, questions=${totalQuestions}, images=${mediaUrls.length}`);
}

async function main() {
  const institution = await prisma.institution.findUniqueOrThrow({ where: { slug: "du" }, select: { id: true } });
  const admin = await prisma.adminUser.findFirst({ orderBy: { id: "asc" }, select: { id: true } });
  if (!admin) {
    throw new Error("No AdminUser found in database. Create an admin first.");
  }
  const subjects = await prisma.subject.findMany({ select: { id: true, slug: true } });
  const subjectIdBySlug = new Map(subjects.map((s) => [s.slug, s.id]));

  const files = fs
    .readdirSync(inputDir)
    .filter((f) => /^\d{4}-\d{2}\.json$/.test(f))
    .sort()
    .reverse();

  if (files.length === 0) {
    throw new Error(`No session JSON files found in ${inputDir}`);
  }

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(inputDir, file), "utf8")) as PaperInput;
    await importPaper(raw, institution.id, admin.id, subjectIdBySlug);
  }
}

main()
  .catch((err) => {
    console.error("IMPORT FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(Number(process.exitCode ?? 0));
  });
