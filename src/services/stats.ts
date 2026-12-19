import { hmacHex } from "@/lib/crypto";
import { addDaysToDateKey, dateKeyToUtcDate, dhakaDateKey } from "@/lib/date";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { getRedis } from "@/lib/redis";

const STATS_TTL_SECONDS = 3 * 24 * 60 * 60;

function visitorKey(dateKey: string): string {
  return `examing:uv:${dateKey}`;
}

function examsKey(dateKey: string): string {
  return `examing:exams:${dateKey}`;
}

export type DailyStatsView = {
  date: string;
  uniqueVisitors: number;
  examsCompleted: number;
};

export async function recordVisitAndReadDailyStats(
  ip: string,
  now = new Date(),
): Promise<DailyStatsView> {
  const date = dhakaDateKey(now);
  const redis = getRedis();
  const visitorHash = hmacHex(`${ip}:${date}`, env.EXAM_HMAC_SECRET).slice(0, 32);

  await redis.pfadd(visitorKey(date), visitorHash);
  await redis.expire(visitorKey(date), STATS_TTL_SECONDS);
  const liveVisitors = await redis.pfcount(visitorKey(date));
  const liveExams = Number((await redis.get(examsKey(date))) ?? 0);

  const stored = await prisma.dailyStats.findUnique({
    where: { date: dateKeyToUtcDate(date) },
  });

  return {
    date,
    uniqueVisitors: Math.max(liveVisitors, stored?.uniqueVisitors ?? 0),
    examsCompleted: Math.max(Number.isFinite(liveExams) ? liveExams : 0, stored?.examsCompleted ?? 0),
  };
}

export async function incrementExamsCompleted(now = new Date()): Promise<void> {
  const date = dhakaDateKey(now);
  const redis = getRedis();
  await redis.incr(examsKey(date));
  await redis.expire(examsKey(date), STATS_TTL_SECONDS);
}

export async function flushDailyStats(now = new Date()): Promise<DailyStatsView[]> {
  const today = dhakaDateKey(now);
  const dates = [addDaysToDateKey(today, -1), today];
  const redis = getRedis();
  const flushed: DailyStatsView[] = [];

  for (const date of dates) {
    const liveVisitors = await redis.pfcount(visitorKey(date));
    const rawExams = Number((await redis.get(examsKey(date))) ?? 0);
    const liveExams = Number.isFinite(rawExams) ? rawExams : 0;
    const dateValue = dateKeyToUtcDate(date);
    const existing = await prisma.dailyStats.findUnique({ where: { date: dateValue } });

    if (!existing && liveVisitors === 0 && liveExams === 0) {
      continue;
    }

    const uniqueVisitors = Math.max(liveVisitors, existing?.uniqueVisitors ?? 0);
    const examsCompleted = Math.max(liveExams, existing?.examsCompleted ?? 0);
    const row = await prisma.dailyStats.upsert({
      where: { date: dateValue },
      update: { uniqueVisitors, examsCompleted },
      create: { date: dateValue, uniqueVisitors, examsCompleted },
    });
    flushed.push({
      date,
      uniqueVisitors: row.uniqueVisitors,
      examsCompleted: row.examsCompleted,
    });
  }

  return flushed;
}
