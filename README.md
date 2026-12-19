# Examing — Fullstack App

Next.js 16 + Prisma 7 + PostgreSQL + Redis (REST API at `/api/v1/*`).

```bash
cp .env.example .env   # then fill local values
bun install
bun run check:connections
bun run db:generate
bun run db:migrate
bun run db:seed
bun run dev            # http://localhost:3000
```

Runtime and builds use Node.js 22; installs use Bun 1.4.5. Never commit `.env`, `local-pdfs/`, `public/uploads/`, or secrets.

## What exists (Wave 3 MVP)

**Student UI (Bengali, mobile-first, no login):**

- `/` — home with daily visitor/exam counters, admission institutions and HSC boards (logo plate with `shortCode` monogram fallback).
- `/institutions/[slug]` — unified paper timeline (own papers + cluster papers with `viaCluster` note and membership history).
- `/exam/[paperId]` — exam mode: group/stream + candidate type + section selection → HMAC signed attempt → timed runner (sessionStorage persistence, question palette, auto-submit) → result with section breakdown, negative marking, ignored-answer notes, multi-method solution tabs and report dialog.
- `/practice/[paperId]` — practice mode with cursor pagination, instant reveal and solution tabs.
- `/admin` — login (Argon2id + HttpOnly signed cookie), reports triage, papers + publish, JSON import, team/permission toggles, audit logs.

**REST API (`/api/v1`):**

| Area | Routes |
| :--- | :--- |
| Public | `health`, `stats/daily`, `institutions`, `institutions/[slug]/papers`, `papers/[id]`, `papers/[id]/start`, `papers/[id]/submit`, `papers/[id]/practice`, `reports` |
| Admin | `admin/auth/{login,logout,me}`, `admin/team`, `admin/audit-logs`, `admin/media`, `admin/imports`, `admin/papers`, `admin/papers/[id]/publish`, `admin/questions/[id]`, `admin/reports`, `admin/reports/[id]` |
| Cron | `cron/cleanup-orphans`, `cron/flush-daily-stats` (`Authorization: Bearer CRON_SECRET` or `x-cron-secret`) |

**Security & behavior:**

- `src/proxy.ts` sets per-request nonce CSP, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy and HSTS in production.
- Grading uses integer thousandths; extra answers beyond section/paper caps are `ignored` (not penalised); candidate penalties apply after raw score.
- Start tokens are base64url JSON + HMAC-SHA256 with `expiresAt = startedAt + duration + 15s`; submit checks token, anti-replay Redis lock, served question ids and option keys.
- Redis dual adapter: local `ioredis` in dev, Upstash REST in production. Rate limits: start/submit 30 per 10 min, practice 60 per 10 min, reports 5 per hour, admin login 10 per 10 min. The limit key is Vercel's client IP (`VERCEL=1`), otherwise one shared `local` bucket. A caller-supplied `X-Forwarded-For` is ignored. Unknown admin emails still run Argon2 so login timing does not reveal whether the email exists.
- Media: multipart `file` ≤ 5 MB (png/jpeg/webp/gif) → sharp WebP q78 max 1400px → SHA-256 dedupe; uploads to CDN when `CDN_UPLOAD_TOKEN` + `CDN_BASE_URL` are set, else gitignored `public/uploads/`.
- Imports: `POST /admin/imports` with `idempotencyKey`; single Prisma transaction creates DRAFT paper + sections + questions; completed batches replay, failed batches can retry with the same key.

## Scripts

- `bun run check:connections` — Postgres + Redis check.
- `bun run db:generate | db:migrate | db:seed` — Prisma tooling and idempotent seed (25 institutions, 8 subjects, 30 chapters, 4 published sample papers).
- `bun run create-admin` — bootstrap/upsert a SUPER_ADMIN from `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`.
- `bun run verify:wave3` — live API, grading, RBAC, media, import and cron verification (needs running app + `ADMIN_EMAIL`/`ADMIN_PASSWORD`; flush `examing:rl:*` before rerunning locally).
- `bun run typecheck` / `bun run build` — TypeScript and production build.

## Data notes

- Database schema: `prisma/schema.prisma` + 8 modular files in `prisma/models/` (18 snake_case tables).
- Seed: idempotent; re-running resets sample papers' section groups (dev only). Sample papers: DU Ka `2024-25` (90/60, pick-2), JU A `2025-26` (`1.125`/Q, `-0.200`), Medical `2024-25` (`-3`/`-5`), HSC Dhaka Physics `2022` (COVID cap `15/25`).
- `logoUrl` is null for seeded institutions until crests are uploaded; UI shows `shortCode` monogram.
- Wave 3 spec: `docs/specs/0001-wave3-fullstack-mvp.md`.

## Deploy (free tier, no card)

Put these in the host's env, never in git. `ENVIRONMENT=production` makes Upstash REST required and sets the admin cookie `Secure`.

1. Neon Postgres: direct URL in `DATABASE_URL` (migrations), pooled URL in `DATABASE_URL_POOLED` (runtime).
2. Upstash Redis: `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Leave `REDIS_URL` unset.
3. Vercel: this Next app. `VERCEL=1` is set by the platform, and rate limits then use `x-vercel-forwarded-for`. Set `ALLOWED_ORIGINS` to the live origin. Generate fresh 32+ character `EXAM_HMAC_SECRET`, `ADMIN_JWT_SECRET`, `CRON_SECRET`.
4. Run `db:migrate`, `db:seed`, then `create-admin` against that database.
5. Call the two cron routes with `Authorization: Bearer <CRON_SECRET>` on a schedule (cleanup orphans, flush daily stats).

Hybrid API: keep `ENVIRONMENT=production` so `/docs` and `/openapi.json` stay off. If that API is not on the same machine as its Next app, proxied users share one rate-limit bucket.
