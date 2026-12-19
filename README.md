# Examing — Fullstack App

Next.js 16 + Prisma 7 + PostgreSQL + Redis (REST API at `/api/v1/*`).

```bash
cp .env.example .env   # then fill local values
bun install
bun run check:connections
bun run db:generate
bun run db:migrate
bun run db:seed
bun run dev
```

- Database schema: `prisma/schema.prisma` + 8 modular files in `prisma/models/` (18 snake_case tables).
- Migrations: `prisma/migrations/` (applied to local `examing_fullstack` via direct `DATABASE_URL`).
- Seed: `prisma/seed.ts` — idempotent; seeds 25 institutions (admission, clusters, 9 HSC boards, medical), 8 cluster memberships, 8 subjects + 30 chapters, and 4 sample papers (DU Ka, JU A `1.125`, Medical `-3`/`-5`, COVID HSC cap `15/25`) with sample questions. Re-running the seed rebuilds the sample papers' sections.

Runtime and builds use Node.js 22; installs use Bun 1.4.5. Never commit `.env`, `local-pdfs/`, or secrets.
