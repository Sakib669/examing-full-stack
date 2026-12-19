# Examing — Fullstack App

Next.js 16 + Prisma 7 + PostgreSQL + Redis (REST API at `/api/v1/*`).

```bash
cp .env.example .env   # then fill local values
bun install
bun run check:connections
bun run dev
```

Runtime and builds use Node.js 22; installs use Bun 1.4.5. Never commit `.env`, `local-pdfs/`, or secrets.
