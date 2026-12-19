import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/crypto";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME?.trim() || "Super Admin";

if (!email || !password || password.length < 8) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) to create or update a super admin.");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const passwordHash = await hashPassword(password);

const admin = await prisma.adminUser.upsert({
  where: { email },
  update: {
    name,
    passwordHash,
    role: "SUPER_ADMIN",
    canRead: true,
    canWrite: true,
    canDelete: true,
    isSuspended: false,
    sessionVersion: { increment: 1 },
  },
  create: {
    email,
    name,
    passwordHash,
    role: "SUPER_ADMIN",
    canRead: true,
    canWrite: true,
    canDelete: true,
  },
  select: { id: true, email: true, role: true, sessionVersion: true },
});

console.log("Admin ready:", admin);
await prisma.$disconnect();
