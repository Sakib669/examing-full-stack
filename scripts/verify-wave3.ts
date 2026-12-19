import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { signPayload } from "../src/lib/crypto";
import { decimalToThousandths, fromThousandths } from "../src/lib/marks";

const BASE_URL = process.env.VERIFY_BASE_URL ?? "http://127.0.0.1:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const CRON_SECRET = process.env.CRON_SECRET;
const connectionString = process.env.DATABASE_URL;

if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !CRON_SECRET || !connectionString) {
  console.error("Set ADMIN_EMAIL, ADMIN_PASSWORD, CRON_SECRET and DATABASE_URL (in .env) first.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

let passed = 0;
function check(name: string, condition: unknown, detail?: unknown): asserts condition {
  if (!condition) {
    console.error(`FAIL: ${name}`, detail ?? "");
    throw new Error(`Verification failed: ${name}`);
  }
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

type Json = Record<string, any>;

async function call(
  method: string,
  path: string,
  options: { body?: unknown; cookie?: string; headers?: Record<string, string>; form?: FormData } = {},
): Promise<{ status: number; json: Json; headers: Headers; text: string }> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers.cookie = options.cookie;
  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${BASE_URL}${path}`, { method, headers, body });
  const text = await res.text();
  let json: Json = {};
  try {
    json = text ? (JSON.parse(text) as Json) : {};
  } catch {
    json = {};
  }
  return { status: res.status, json, headers: res.headers, text };
}

function extractCookie(headers: Headers): string {
  const setCookie = headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0] ?? "";
}

async function login(email: string, password: string) {
  const res = await call("POST", "/api/v1/admin/auth/login", { body: { email, password } });
  return { ...res, cookie: extractCookie(res.headers) };
}

const stamp = Date.now();
const createdAdminEmails = [`viewer-${stamp}@verify.local`];
const importKeys = [`verify-fail-retry-${stamp}`, `verify-second-${stamp}`];
let gstPaperId: number | null = null;
let importedPaperId: number | null = null;
const uploadedStorageKeys: string[] = [];

const sectionsByPaper = new Map<number, number[]>();
const allSections = await prisma.examSection.findMany({
  where: { group: { paperId: { in: [1, 2, 3, 4] } } },
  select: { id: true, group: { select: { paperId: true } } },
  orderBy: { id: "asc" },
});
for (const s of allSections) {
  const list = sectionsByPaper.get(s.group.paperId) ?? [];
  list.push(s.id);
  sectionsByPaper.set(s.group.paperId, list);
}
const duSecs = sectionsByPaper.get(1) ?? [];
const juSecs = sectionsByPaper.get(2) ?? [];
const medSecs = sectionsByPaper.get(3) ?? [];
const hscSecs = sectionsByPaper.get(4) ?? [];

const questionsByPaper = new Map<number, number[]>();
const allQuestions = await prisma.question.findMany({
  where: { section: { group: { paperId: { in: [2, 3, 4] } } } },
  select: { id: true, section: { select: { group: { select: { paperId: true } } } } },
  orderBy: { id: "asc" },
});
for (const q of allQuestions) {
  const list = questionsByPaper.get(q.section.group.paperId) ?? [];
  list.push(q.id);
  questionsByPaper.set(q.section.group.paperId, list);
}
const juQs = questionsByPaper.get(2) ?? [];
const medQs = questionsByPaper.get(3) ?? [];
const hscQs = questionsByPaper.get(4) ?? [];

try {
  // --- Pure math sanity ---
  check("thousandths parse 1.125", decimalToThousandths({ toString: () => "1.125" }) === 1125);
  check(
    "thousandths sum is integer exact",
    fromThousandths(1125 - 200) === 0.925 &&
      fromThousandths(1125 * 2 - 200) === 2.05 &&
      fromThousandths(1000 - 250) === 0.75 &&
      decimalToThousandths({ toString: () => "0.200" }) === 200,
  );

  // --- Health & security headers ---
  const health = await call("GET", "/api/v1/health");
  check("health 200 status ok", health.status === 200 && health.json.status === "ok", health);
  const csp = health.headers.get("content-security-policy") ?? "";
  check(
    "CSP has nonce, strict-dynamic, frame-ancestors none",
    /'nonce-[a-z0-9]+'/.test(csp) && csp.includes("'strict-dynamic'") && csp.includes("frame-ancestors 'none'"),
    csp,
  );
  check(
    "security headers set",
    health.headers.get("x-content-type-options") === "nosniff" &&
      health.headers.get("x-frame-options") === "DENY" &&
      health.headers.get("referrer-policy") === "strict-origin-when-cross-origin",
  );
  check(
    "nonce changes per request",
    (csp.match(/'nonce-([a-z0-9]+)'/)?.[1] ?? "") !==
      ((await call("GET", "/api/v1/health")).headers.get("content-security-policy")?.match(/'nonce-([a-z0-9]+)'/)?.[1] ?? "same"),
  );

  // --- Institutions ---
  const admission = await call("GET", "/api/v1/institutions?category=ADMISSION");
  check("admission institutions returned", admission.status === 200 && admission.json.items.length >= 16, admission.json);
  check(
    "institution card has shortCode and paperCount",
    admission.json.items.some((i: Json) => i.slug === "du" && i.shortCode === "DU" && i.paperCount >= 1),
  );
  const hsc = await call("GET", "/api/v1/institutions?category=HSC");
  check("HSC boards returned", hsc.status === 200 && hsc.json.items.length === 9, hsc.json);
  const badCategory = await call("GET", "/api/v1/institutions?category=NOPE");
  check("invalid category rejected", badCategory.status === 400 && badCategory.json.error.code === "VALIDATION_ERROR");

  // --- Timeline + cluster timeline ---
  const juTimeline = await call("GET", "/api/v1/institutions/ju/papers?limit=1");
  check(
    "JU timeline returns own paper",
    juTimeline.status === 200 && juTimeline.json.papers.length === 1 && juTimeline.json.papers[0].id === 2,
    juTimeline.json,
  );
  const gst = await prisma.institution.findUniqueOrThrow({ where: { slug: "gst" } });
  const gstPaper = await prisma.examPaper.create({
    data: {
      institutionId: gst.id,
      unitOrGroup: "Verify GST",
      sessionLabel: "2021-22",
      shiftLabel: `V${stamp}`,
      mcqDurationMinutes: 30,
      totalPrintedQuestions: 1,
      maxAnswerableQuestions: 1,
      totalMcqMarks: 1,
      status: "PUBLISHED",
    },
    select: { id: true },
  });
  gstPaperId = gstPaper.id;
  const jnuTimeline = await call("GET", "/api/v1/institutions/jnu/papers");
  check(
    "JnU timeline includes GST cluster paper in membership range",
    jnuTimeline.status === 200 &&
      jnuTimeline.json.memberships.some((m: Json) => m.clusterSlug === "gst") &&
      jnuTimeline.json.papers.some(
        (p: Json) => p.id === gstPaperId && p.viaCluster?.slug === "gst",
      ),
    jnuTimeline.json,
  );
  const missingInstitution = await call("GET", "/api/v1/institutions/no-such/papers");
  check("unknown institution 404", missingInstitution.status === 404);
  const badCursor = await call("GET", "/api/v1/institutions/ju/papers?cursor=not-a-cursor");
  check("bad cursor rejected", badCursor.status === 400 && badCursor.json.error.code === "INVALID_CURSOR");

  // --- Stats daily ---
  const stats = await call("GET", "/api/v1/stats/daily");
  check(
    "daily stats counts visitor",
    stats.status === 200 && /^\d{4}-\d{2}-\d{2}$/.test(stats.json.date) && stats.json.uniqueVisitors >= 1,
    stats.json,
  );

  // --- Start & submit: selection rules ---
  const missingElectives = await call("POST", "/api/v1/papers/1/start", {
    body: { applicantStream: "SCIENCE", selectedSectionIds: duSecs.slice(0, 3) },
  });
  check(
    "missing elective pick rejected",
    missingElectives.status === 400 && missingElectives.json.error.code === "INVALID_SELECTION",
    missingElectives.json,
  );
  const tooManyElectives = await call("POST", "/api/v1/papers/1/start", {
    body: { applicantStream: "SCIENCE", selectedSectionIds: duSecs.slice(0, 5) },
  });
  check("too many electives rejected", tooManyElectives.status === 400);
  const unknownSection = await call("POST", "/api/v1/papers/1/start", {
    body: { applicantStream: "SCIENCE", selectedSectionIds: [...duSecs.slice(0, 3), 999999] },
  });
  check("unknown section rejected", unknownSection.status === 400 && unknownSection.json.error.code === "INVALID_SELECTION");

  const duStart = await call("POST", "/api/v1/papers/1/start", {
    body: { applicantStream: "SCIENCE", selectedSectionIds: duSecs.slice(0, 4) },
  });
  check(
    "DU start returns selected sections without answer key",
    duStart.status === 200 &&
      duStart.json.sections.length === 4 &&
      duStart.json.sections.some((s: Json) => s.id === duSecs[2]) &&
      !duStart.text.includes("correctKey") &&
      !duStart.text.includes("solutions"),
    duStart.json,
  );
  const duStartBadToken = duStart.json.attempt.token as string;
  check("start token is signed payload", duStartBadToken.split(".").length === 2);

  // --- JU grading 1.125 / -0.200 ---
  const juStart = await call("POST", "/api/v1/papers/2/start", {
    body: { applicantStream: "SCIENCE", selectedSectionIds: juSecs },
  });
  check("JU start 200", juStart.status === 200, juStart.json);
  check("JU start has no correctKey", !juStart.text.includes("correctKey") && !juStart.text.includes("solutions"));
  const juToken = juStart.json.attempt.token as string;
  check(
    "JU start exposes 3 served questions",
    juStart.json.sections.reduce((sum: number, s: Json) => sum + s.questions.length, 0) === 3,
  );
  const juSubmit = await call("POST", "/api/v1/papers/2/submit", {
    body: {
      token: juToken,
      answers: [
        { questionId: juQs[0], selectedKey: "ক" },
        { questionId: juQs[1], selectedKey: "গ" },
      ],
    },
  });
  check("JU submit 200", juSubmit.status === 200, juSubmit.json);
  const juSummary = juSubmit.json.summary;
  check("JU correct=1 wrong=1 unanswered=1", juSummary.correct === 1 && juSummary.wrong === 1 && juSummary.unanswered === 1, juSummary);
  check("JU raw score 0.925 (integer thousandths)", juSummary.rawScore === 0.925 && juSummary.netScore === 0.925, juSummary);
  check("JU percentage 1.03", juSummary.percentage === 1.03, juSummary);
  check("JU submit returns correctKey and solutions", juSubmit.text.includes("correctKey") && Array.isArray(juSubmit.json.sections[0].questions[0].solutions));
  const resolvedQ = juSubmit.json.sections.flatMap((s: Json) => s.questions).find((q: Json) => q.questionId === juQs[0]);
  check("JU question solution present", resolvedQ && resolvedQ.solutions.length >= 1, resolvedQ);

  const juReplay = await call("POST", "/api/v1/papers/2/submit", { body: { token: juToken, answers: [] } });
  check("replay blocked with 409", juReplay.status === 409 && juReplay.json.error.code === "ALREADY_SUBMITTED", juReplay.json);

  // invalid answer key & outside question
  const badStart = await call("POST", "/api/v1/papers/2/start", {
    body: { applicantStream: "SCIENCE", selectedSectionIds: juSecs },
  });
  const badKeySubmit = await call("POST", "/api/v1/papers/2/submit", {
    body: { token: badStart.json.attempt.token, answers: [{ questionId: juQs[0], selectedKey: "zz" }] },
  });
  check("invalid option key rejected", badKeySubmit.status === 400 && badKeySubmit.json.error.code === "INVALID_ANSWER", badKeySubmit.json);
  const outsideSubmit = await call("POST", "/api/v1/papers/2/submit", {
    body: { token: badStart.json.attempt.token, answers: [{ questionId: 999999, selectedKey: "ক" }] },
  });
  check("answer outside attempt rejected", outsideSubmit.status === 400 && outsideSubmit.json.error.code === "INVALID_ANSWER");

  // tampered token
  const tampered = `${juStart.json.attempt.token.slice(0, -2)}xx`;
  const tamperedSubmit = await call("POST", "/api/v1/papers/2/submit", { body: { token: tampered, answers: [] } });
  check("tampered token rejected", tamperedSubmit.status === 400 && tamperedSubmit.json.error.code === "INVALID_TOKEN");

  // expired token
  const expiredPayload = {
    v: 1,
    paperId: 4,
    startedAt: Date.now() - 10_000,
    expiresAt: Date.now() - 5_000,
    shuffleSeed: "abc",
    applicantStream: "SCIENCE",
    candidateType: "FIRST_TIMER",
    lockedSections: [{ sectionId: hscSecs[0], questionIds: hscQs }],
  };
  const expiredToken = signPayload(expiredPayload, process.env.EXAM_HMAC_SECRET as string);
  const expiredSubmit = await call("POST", "/api/v1/papers/4/submit", { body: { token: expiredToken, answers: [] } });
  check("expired token rejected", expiredSubmit.status === 400 && expiredSubmit.json.error.code === "TOKEN_EXPIRED", expiredSubmit.json);

  // --- Medical penalties ---
  const medAnswers = [
    { questionId: medQs[0], selectedKey: "ক" },
    { questionId: medQs[1], selectedKey: "খ" },
    { questionId: medQs[3], selectedKey: "ক" },
  ];
  for (const [candidateType, expectedPenalty, expectedNet] of [
    ["FIRST_TIMER", 0, 1.75],
    ["SECOND_TIMER", 3, -1.25],
    ["ADMITTED_SECOND_TIMER", 5, -3.25],
  ] as const) {
    const start = await call("POST", "/api/v1/papers/3/start", {
      body: { applicantStream: "SCIENCE", candidateType, selectedSectionIds: medSecs },
    });
    const submit = await call("POST", "/api/v1/papers/3/submit", {
      body: { token: start.json.attempt.token, answers: medAnswers },
    });
    const s = submit.json.summary;
    check(
      `Medical ${candidateType}: raw 1.75 penalty ${expectedPenalty} net ${expectedNet}`,
      submit.status === 200 && s.rawScore === 1.75 && s.penalty === expectedPenalty && s.netScore === expectedNet && s.passed === false,
      submit.json,
    );
  }

  // --- Practice ---
  const practice1 = await call("GET", "/api/v1/papers/2/practice?limit=2");
  check(
    "practice page returns answers and cursor",
    practice1.status === 200 && practice1.json.items.length === 2 && practice1.json.nextCursor && "correctKey" in practice1.json.items[0],
    practice1.json,
  );
  const practice2 = await call("GET", `/api/v1/papers/2/practice?limit=2&cursor=${encodeURIComponent(practice1.json.nextCursor)}`);
  check(
    "practice second page is different",
    practice2.status === 200 && practice2.json.items[0].id !== practice1.json.items[0].id,
  );
  const practiceMissing = await call("GET", "/api/v1/papers/99999/practice");
  check("practice unknown paper 404", practiceMissing.status === 404);

  // --- Public report ---
  const report = await call("POST", "/api/v1/reports", {
    body: { questionId: juQs[0], issueType: "TYPO", note: "verify report" },
  });
  check("public report created", report.status === 201 && report.json.status === "OPEN", report.json);
  const badReport = await call("POST", "/api/v1/reports", {
    body: { questionId: juQs[0], issueType: "NOPE" },
  });
  check("bad report rejected", badReport.status === 400);

  // --- Cron auth & flush ---
  const cronNoAuth = await call("GET", "/api/v1/cron/cleanup-orphans");
  check("cron requires secret", cronNoAuth.status === 401);
  const cronCleanup = await call("GET", "/api/v1/cron/cleanup-orphans", {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
  check("cron cleanup works", cronCleanup.status === 200 && typeof cronCleanup.json.purged === "number", cronCleanup.json);
  const cronFlush = await call("GET", "/api/v1/cron/flush-daily-stats", {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
  check(
    "cron flush returns today row",
    cronFlush.status === 200 && cronFlush.json.items.length >= 1 && cronFlush.json.items[0].uniqueVisitors >= 1,
    cronFlush.json,
  );
  const storedToday = await prisma.dailyStats.findUnique({ where: { date: new Date(`${stats.json.date}T00:00:00.000Z`) } });
  check("daily_stats row persisted", storedToday !== null && storedToday.uniqueVisitors >= 1, storedToday);

  // --- Admin auth ---
  const badLogin = await login(ADMIN_EMAIL, "wrong-password-123");
  check("bad admin login 401", badLogin.status === 401 && badLogin.json.error.code === "INVALID_CREDENTIALS", badLogin.json);
  const superLogin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  check(
    "super admin login sets HttpOnly SameSite=Strict cookie",
    superLogin.status === 200 &&
      /HttpOnly/.test(superLogin.headers.get("set-cookie") ?? "") &&
      /SameSite=Strict/.test(superLogin.headers.get("set-cookie") ?? "") &&
      superLogin.cookie.startsWith("examing_admin="),
    superLogin.headers.get("set-cookie"),
  );
  const superCookie = superLogin.cookie;
  check("login response hides passwordHash", !superLogin.text.includes("passwordHash") && !superLogin.text.includes("argon2"));
  const me = await call("GET", "/api/v1/admin/auth/me", { cookie: superCookie });
  check("me returns super admin", me.status === 200 && me.json.admin.role === "SUPER_ADMIN" && me.json.admin.email === ADMIN_EMAIL.toLowerCase(), me.json);
  const meNoCookie = await call("GET", "/api/v1/admin/auth/me");
  check("me without cookie 401", meNoCookie.status === 401);

  // --- Team & instant revocation ---
  const viewerEmail = createdAdminEmails[0] as string;
  const viewerPassword = "ViewerPass#2026";
  const teamCreate = await call("POST", "/api/v1/admin/team", {
    cookie: superCookie,
    body: {
      email: viewerEmail,
      name: "Verify Viewer",
      password: viewerPassword,
      role: "VIEWER",
      canRead: true,
      canWrite: false,
      canDelete: false,
    },
  });
  check("super admin creates viewer", teamCreate.status === 201 && teamCreate.json.admin.role === "VIEWER", teamCreate.json);
  const viewerId = teamCreate.json.admin.id as number;
  check("team create hides password", !teamCreate.text.includes("passwordHash"));

  const viewerLogin = await login(viewerEmail, viewerPassword);
  check("viewer login works", viewerLogin.status === 200, viewerLogin.json);
  const viewerCookie = viewerLogin.cookie;
  const viewerTeam = await call("GET", "/api/v1/admin/team", { cookie: viewerCookie });
  check("viewer can read team", viewerTeam.status === 200);
  const viewerCreateAttempt = await call("POST", "/api/v1/admin/team", {
    cookie: viewerCookie,
    body: { email: `x-${stamp}@verify.local`, name: "X", password: "Password#123", role: "EDITOR" },
  });
  check("viewer cannot create team member (403)", viewerCreateAttempt.status === 403, viewerCreateAttempt.json);
  const viewerWriteAttempt = await call("PATCH", "/api/v1/admin/reports/999999", {
    cookie: viewerCookie,
    body: { status: "RESOLVED" },
  });
  check("viewer without canWrite forbidden (403)", viewerWriteAttempt.status === 403, viewerWriteAttempt.json);
  const viewerImportDenied = await call("POST", "/api/v1/admin/imports", {
    cookie: viewerCookie,
    body: { idempotencyKey: `denied-import-${stamp}` },
  });
  check("viewer without canWrite cannot import (403)", viewerImportDenied.status === 403, viewerImportDenied.json);

  const viewerUpdate = await call("PATCH", "/api/v1/admin/team", {
    cookie: superCookie,
    body: { adminId: viewerId, canWrite: true },
  });
  check(
    "permission update bumps sessionVersion",
    viewerUpdate.status === 200 && viewerUpdate.json.admin.sessionVersion === 2 && viewerUpdate.json.admin.canWrite === true,
    viewerUpdate.json,
  );
  const oldViewerMe = await call("GET", "/api/v1/admin/auth/me", { cookie: viewerCookie });
  check("old viewer cookie revoked instantly", oldViewerMe.status === 401);
  const viewerLogin2 = await login(viewerEmail, viewerPassword);
  check("viewer re-login picks up new permission", viewerLogin2.status === 200 && viewerLogin2.json.admin.canWrite === true);
  const selfSuspend = await call("PATCH", "/api/v1/admin/team", {
    cookie: superCookie,
    body: { adminId: me.json.admin.id, isSuspended: true },
  });
  check("super admin cannot self-suspend", selfSuspend.status === 400 && selfSuspend.json.error.code === "SELF_LOCKOUT");

  // --- Media upload & dedupe ---
  const { default: sharp } = await import("sharp");
  const pngBytes = new Uint8Array(
    await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 15, g: 118, b: 110 } } })
      .png()
      .toBuffer(),
  );
  const uploadForm = () => {
    const form = new FormData();
    form.append("file", new Blob([pngBytes], { type: "image/png" }), "tiny.png");
    return form;
  };
  const media1 = await call("POST", "/api/v1/admin/media", { cookie: superCookie, form: uploadForm() });
  check(
    "media upload compresses to webp and returns url",
    media1.status === 201 && media1.json.asset.url.endsWith(".webp") && media1.json.asset.status === "PENDING",
    media1.json,
  );
  const media2 = await call("POST", "/api/v1/admin/media", { cookie: superCookie, form: uploadForm() });
  check("media dedupe returns same asset", media2.status === 201 && media2.json.asset.id === media1.json.asset.id);
  uploadedStorageKeys.push(media1.json.asset.storageKey);
  const mediaUrl = media1.json.asset.url as string;

  // --- Crash-safe import: fail then retry same idempotency key ---
  const importBase = {
    idempotencyKey: importKeys[0],
    institutionSlug: "dhaka-board",
    unitOrGroup: "Verify Import",
    sessionLabel: "2099-00",
    shiftLabel: "T1",
    examStage: "TEST",
    targetGroups: ["SCIENCE"],
    language: "BN",
    mcqDurationMinutes: 10,
    totalPrintedQuestions: 2,
    maxAnswerableQuestions: 2,
    totalMcqMarks: 2,
    overallPassMark: 1,
    hasWrittenPartSkipped: false,
    sourceNoteBn: "Verification import",
    sectionGroups: [
      {
        titleBn: "যাচাই অংশ",
        applicantStream: null,
        ruleType: "MANDATORY",
        pickCount: null,
        sections: [
          {
            subjectSlug: "physics",
            titleBn: "যাচাই পদার্থবিজ্ঞান",
            questionCount: 2,
            maxAnswerableCount: 1,
            marksPerQuestion: 1,
            negativeMark: 0.25,
            questions: [
              {
                questionNo: 1,
                bodyText: "যাচাই প্রশ্ন এক",
                imageUrl: mediaUrl,
                options: [
                  { key: "ক", text: "এক" },
                  { key: "খ", text: "দুই" },
                ],
                correctKey: "খ",
                solutions: [
                  { methodType: "STANDARD", titleBn: "মূল পদ্ধতি", contentText: "$1+1=2$" },
                  { methodType: "SHORTCUT", titleBn: "শর্টকাট", contentText: "$2-1=1$" },
                ],
              },
              {
                questionNo: 2,
                bodyText: "যাচাই প্রশ্ন দুই",
                options: [
                  { key: "ক", text: "এক" },
                  { key: "খ", text: "দুই" },
                ],
                correctKey: "ক",
                solutions: [{ methodType: "STANDARD", titleBn: "মূল পদ্ধতি", contentText: "ব্যাখ্যা" }],
              },
            ],
          },
        ],
      },
    ],
  };
  const failedImport = await call("POST", "/api/v1/admin/imports", {
    cookie: superCookie,
    body: {
      ...importBase,
      sectionGroups: [
        {
          ...importBase.sectionGroups[0],
          sections: [{ ...importBase.sectionGroups[0].sections[0], subjectSlug: "no-such-subject" }],
        },
      ],
    },
  });
  check("broken import rejected", failedImport.status === 400 && failedImport.json.error.code === "INVALID_IMPORT", failedImport.json);
  const failedBatch = await prisma.importBatch.findUnique({ where: { idempotencyKey: importKeys[0] } });
  check("failed import batch saved as FAILED", failedBatch?.status === "FAILED" && failedBatch.errorLog !== null);

  const retryImport = await call("POST", "/api/v1/admin/imports", { cookie: superCookie, body: importBase });
  check("retry with same idempotency key completes", retryImport.status === 201 && retryImport.json.status === "COMPLETED", retryImport.json);
  importedPaperId = retryImport.json.paperId as number;
  const retryBatch = await prisma.importBatch.findUnique({ where: { idempotencyKey: importKeys[0] } });
  check("batch retryCount incremented", retryBatch?.status === "COMPLETED" && retryBatch.retryCount === 1 && retryBatch.paperId === importedPaperId);
  const replayImport = await call("POST", "/api/v1/admin/imports", { cookie: superCookie, body: importBase });
  check("completed import replays without duplicate", replayImport.status === 200 && replayImport.json.replayed === true && replayImport.json.paperId === importedPaperId);
  const attachedAsset = await prisma.mediaAsset.findUnique({ where: { id: media1.json.asset.id } });
  check("media asset attached to batch", attachedAsset?.status === "ATTACHED" && attachedAsset.batchId === retryImport.json.batchId);
  const draftPaper = await prisma.examPaper.findUnique({ where: { id: importedPaperId }, include: { sectionGroups: { include: { sections: { include: { questions: true } } } } } });
  check(
    "imported paper is DRAFT with 2 questions, 1 answerable cap",
    draftPaper?.status === "DRAFT" &&
      draftPaper.sectionGroups[0]?.sections[0]?.questions.length === 2 &&
      draftPaper.sectionGroups[0]?.sections[0]?.maxAnswerableCount === 1,
    draftPaper?.status,
  );
  const importList = await call("GET", "/api/v1/admin/imports", { cookie: superCookie });
  check(
    "imports list includes batch",
    importList.status === 200 && importList.json.items.some((b: Json) => b.id === retryImport.json.batchId && b.status === "COMPLETED"),
  );

  // --- Publish ---
  const unpublishCheck = await call("GET", `/api/v1/papers/${importedPaperId}/practice`);
  check("draft paper hidden from public", unpublishCheck.status === 404);
  const published = await call("PATCH", `/api/v1/admin/papers/${importedPaperId}/publish`, { cookie: superCookie });
  check("draft published", published.status === 200 && published.json.status === "PUBLISHED" && published.json.questionCount === 2, published.json);
  const draftRow = draftPaper!.sectionGroups[0]!.sections[0]!;
  const capStart = await call("POST", `/api/v1/papers/${importedPaperId}/start`, {
    body: { applicantStream: "SCIENCE", selectedSectionIds: [draftRow.id] },
  });
  check("published paper start ok", capStart.status === 200, capStart.json);
  const [q1, q2] = draftRow.questions.sort((a, b) => a.questionNo - b.questionNo);
  const reportImported = await call("POST", "/api/v1/reports", {
    body: { questionId: q1!.id, issueType: "WRONG_ANSWER", note: "verify cap report" },
  });
  check("report on imported question created", reportImported.status === 201, reportImported.json);
  const capSubmit = await call("POST", `/api/v1/papers/${importedPaperId}/submit`, {
    body: {
      token: capStart.json.attempt.token,
      answers: [
        { questionId: q1!.id, selectedKey: q1!.correctKey },
        { questionId: q2!.id, selectedKey: q2!.correctKey },
      ],
    },
  });
  const capSummary = capSubmit.json.summary;
  check(
    "maxAnswerableCount ignores extra answered question",
    capSubmit.status === 200 &&
      capSummary.correct === 1 &&
      capSummary.ignored === 1 &&
      capSummary.rawScore === 1 &&
      capSummary.netScore === 1 &&
      capSummary.passed === true,
    capSubmit.json,
  );

  // --- Question edit + revision + report resolve + cache purge ---
  const edit = await call("PATCH", `/api/v1/admin/questions/${q1!.id}`, {
    cookie: superCookie,
    body: {
      bodyText: "যাচাই প্রশ্ন এক (সম্পাদিত)",
      imageUrl: mediaUrl,
      options: [
        { key: "ক", text: "এক" },
        { key: "খ", text: "দুই" },
        { key: "গ", text: "তিন" },
      ],
      correctKey: "খ",
      editReason: "verify edit",
      solutions: [
        { methodType: "STANDARD", titleBn: "মূল পদ্ধতি", contentText: "$1+1=2$", isPrimary: true },
        { methodType: "SHORTCUT", titleBn: "শর্টকাট ট্রিক", contentText: "$2-1=1$" },
      ],
    },
  });
  check(
    "question edit saves solution methods",
    edit.status === 200 &&
      edit.json.question.bodyText === "যাচাই প্রশ্ন এক (সম্পাদিত)" &&
      edit.json.question.solutions.length === 2 &&
      edit.json.question.solutions[1].methodType === "SHORTCUT",
    edit.json,
  );
  const revisions = await prisma.questionRevision.count({ where: { questionId: q1!.id } });
  check("question revision saved", revisions === 1);
  const paperAfterEdit = await prisma.examPaper.findUniqueOrThrow({ where: { id: importedPaperId }, select: { version: true } });
  check(
    "paper version bumped on edit",
    published.json.version >= 2 && paperAfterEdit.version === published.json.version + 1,
    { published: published.json.version, afterEdit: paperAfterEdit.version },
  );
  const reportsList = await call("GET", "/api/v1/admin/reports", { cookie: superCookie });
  check(
    "report on edited question auto resolved",
    reportsList.status === 200 && reportsList.json.items.some((r: Json) => r.id === reportImported.json.id && r.status === "RESOLVED"),
  );
  const reportPatch = await call("PATCH", `/api/v1/admin/reports/${report.json.id}`, {
    cookie: superCookie,
    body: { status: "DISMISSED" },
  });
  check("report triage update works", reportPatch.status === 200 && reportPatch.json.report.status === "DISMISSED", reportPatch.json);

  // --- Admin papers & audit logs ---
  const adminPapers = await call("GET", "/api/v1/admin/papers", { cookie: superCookie });
  check(
    "admin papers list includes imported paper",
    adminPapers.status === 200 && adminPapers.json.items.some((p: Json) => p.id === importedPaperId && p.questionCount === 2),
  );
  const auditLogs = await call("GET", "/api/v1/admin/audit-logs?limit=100", { cookie: superCookie });
  const actions = (auditLogs.json.items ?? []).map((a: Json) => a.action);
  check(
    "audit log records login failure, success, permission change, import, edit",
    auditLogs.status === 200 &&
      actions.includes("LOGIN_FAILED") &&
      actions.includes("LOGIN_SUCCESS") &&
      actions.includes("PERMISSION_CHANGED") &&
      actions.includes("BULK_IMPORT") &&
      actions.includes("UPDATE"),
    [...new Set(actions)],
  );
  check(
    "audit log rows carry ip and device info",
    auditLogs.json.items.some((a: Json) => a.ipAddress && a.deviceLabel !== undefined),
  );
  const bypassLogout = await call("POST", "/api/v1/admin/auth/logout", { cookie: superCookie });
  check("logout clears cookie", bypassLogout.status === 200 && (bypassLogout.headers.get("set-cookie") ?? "").includes("Max-Age=0"));
  const oldCookieAfterLogout = await call("GET", "/api/v1/admin/auth/me", { cookie: superCookie });
  check("stateless cookie remains valid until client drops it (expected)", oldCookieAfterLogout.status === 200);

  console.log(`\nAll ${passed} checks passed.`);
} finally {
  // Cleanup test artifacts, keep audit logs.
  if (importedPaperId) {
    await prisma.examPaper.delete({ where: { id: importedPaperId } }).catch(() => undefined);
  }
  if (gstPaperId) {
    await prisma.examPaper.delete({ where: { id: gstPaperId } }).catch(() => undefined);
  }
  await prisma.importBatch.deleteMany({ where: { idempotencyKey: { in: importKeys } } }).catch(() => undefined);
  await prisma.importBatch.deleteMany({ where: { idempotencyKey: `denied-import-${stamp}` } }).catch(() => undefined);
  if (uploadedStorageKeys.length > 0) {
    await prisma.mediaAsset.deleteMany({ where: { storageKey: { in: uploadedStorageKeys } } }).catch(() => undefined);
    const { unlink } = await import("node:fs/promises");
    const path = await import("node:path");
    for (const storageKey of uploadedStorageKeys) {
      await unlink(path.join(process.cwd(), "public", "uploads", path.basename(storageKey))).catch(() => undefined);
    }
  }
  await prisma.adminUser.deleteMany({ where: { email: { in: createdAdminEmails } } }).catch(() => undefined);
  // Keep the test report resolved/removed rows tidy: delete test reports only.
  await prisma.questionReport.deleteMany({ where: { questionId: juQs[0], issueType: "TYPO", note: "verify report" } }).catch(() => undefined);
  await prisma.questionReport.deleteMany({ where: { issueType: "WRONG_ANSWER", note: "verify cap report" } }).catch(() => undefined);
  await prisma.$disconnect();
}
