# Wave 3 Fullstack MVP Spec

**Status:** Accepted (already approved in root master plan; this file records the build decisions)
**Date:** 2026-12-19
**Scope:** `fullstack-app/` only. `hybrid-app/` stays untouched until Wave 4.

## Summary

Build the free, login free, MCQ only exam platform in the existing Next.js 16 app. It covers the public REST API under `/api/v1/*`, a signed exam start and submit flow, daily visitor counting with Redis HyperLogLog, the admin RBAC API with audit trail, crash safe imports and media staging, plus the mobile first student UI and a small admin screen.

## Requirements

- Public student endpoints: health, daily stats, institutions, institution papers timeline, paper start, paper submit, paper practice, report create.
- Admin endpoints: login, logout, me, team list/create/update, audit logs, media upload, imports list/create (retry by same idempotency key), publish paper, edit question, reports list/update.
- Cron endpoints: cleanup orphan media, flush daily stats. Both require `CRON_SECRET`.
- Every route validates input with Zod, returns no raw ORM rows, and never logs secrets.
- Exam start strips `correctKey` and solutions. Submit verifies HMAC, server deadline, and a Redis anti replay lock.
- Grading uses integer thousandths, respects section `maxAnswerableCount`, paper `maxAnswerableQuestions`, negative marks, and medical candidate penalties.
- `src/proxy.ts` sets a per request nonce CSP and security headers.
- UI follows the locked design tokens: light and dark themes, Noto Sans Bengali, Hind Siliguri, JetBrains Mono, Phosphor icons, 48px plus tap targets, exam mode and practice mode.
- Admin actions write `AdminAuditLog`. Permission change bumps `sessionVersion` for instant revocation.
- Existing Wave 1 and Wave 2 behavior stays intact.

## Decision

- **API shape:** success returns the resource or `{ items, nextCursor }`. Errors return `{ error: { code, message } }` with the right HTTP status.
- **Redis:** one small dual adapter. `ioredis` when `REDIS_URL` is set, Upstash REST fetch in production. Every write key sets EX or EXAT.
- **Exam token:** base64url JSON payload plus HMAC SHA256 signature with `EXAM_HMAC_SECRET`. Payload holds paper id, started time, expiry, shuffle seed, applicant stream, candidate type, and locked section ids. No database write on start or submit.
- **Grading:** marks stored as thousandths integers. Answered questions beyond a section cap or paper cap are ignored, not penalised. Net score can go negative. Candidate penalty applies after section totals.
- **Grading rules:** `FIRST_TIMER` has no penalty, `SECOND_TIMER` uses `secondTimerPenalty`, `ADMITTED_SECOND_TIMER` uses `admittedSecondTimerPenalty`.
- **Rate limits:** fixed window counters in Redis. Start and submit 30 per 10 minutes per IP. Reports 5 per hour per IP. Practice 60 per 10 minutes per IP. Admin login 10 per 10 minutes per IP.
- **Admin auth:** `@node-rs/argon2` password hashes, HMAC signed HttpOnly SameSite Strict cookie, live DB check of flags and `sessionVersion` on every admin request.
- **Media:** accept multipart image up to 5 MB, compress to WebP with sharp, dedupe by SHA256 in `media_assets`. Upload to CDN when `CDN_UPLOAD_TOKEN` and `CDN_BASE_URL` are set, otherwise write to gitignored `public/uploads/` for local development.
- **Daily stats:** date key uses Asia/Dhaka. HyperLogLog stores HMAC hashes of visitor IP plus date, never raw IP. Keys get a 3 day TTL. Cron upserts `daily_stats` using the max of stored and live values.
- **Timeline:** an institution shows its own published papers plus papers of every cluster it joined during the membership session range.
- **Performance:** public reads rely on plain Prisma selects and cache headers. No new cache layer in this wave.

## Data flow

1. Student opens home, picks category and institution, sees the unified paper timeline.
2. Exam mode calls `POST /api/v1/papers/:id/start` with chosen electives and stream. Server returns stripped questions plus signed token.
3. Student answers locally in Zustand with sessionStorage persistence. Submit sends token and answers. Server grades and returns keys, solutions, and breakdown.
4. Practice mode pages through `GET /api/v1/papers/:id/practice` and reveals answers per question for instant feedback.
5. Admin logs in, manages reports, papers, imports, team, and audit log. Every change writes an audit row and clears the paper answer key cache.

## Build plan

1. Spec and dependencies.
2. Core libs: redis adapter, rate limit, crypto, api helpers, auth.
3. Exam, report, stats, and institution services plus grading check script.
4. Public and cron route handlers.
5. Admin route handlers.
6. `proxy.ts` nonce CSP and security headers.
7. Tailwind v4, theme, fonts, shared UI components.
8. Student pages: home, institution timeline, exam runner, practice runner.
9. Admin page: login, reports, papers, imports, team, audit.
10. Verify with typecheck, build, live API check script, SQL checks, and browser check. Update README, context, and handoff.

## Consequences

- No student attempt rows in Postgres, so the database stays tiny.
- Anti replay lock depends on Redis being reachable. If Redis is down, submit fails closed.
- Local media fallback only works in local development. Production needs CDN env values.
- Admin UI is intentionally small in this wave. Bulk JSON import and question edit exist as APIs first.

## Follow-up

- Wave 4 mirrors this contract in FastAPI and SQLAlchemy.
- Wave 5 runs the security audit and responsive review.
- Later: full admin import wizard with IndexedDB resume and live KaTeX editor polish.
