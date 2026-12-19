import { ApiError, getApproxLocation, getClientIp, getDeviceLabel } from "@/lib/api";
import { signPayload, verifySignedPayload } from "@/lib/crypto";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import type { AdminRole, AuditAction } from "@/generated/prisma/enums";

export const ADMIN_COOKIE_NAME = "examing_admin";
export const ADMIN_SESSION_TTL_SECONDS = 8 * 60 * 60;

type AdminSessionPayload = {
  adminId: number;
  sessionVersion: number;
  exp: number;
};

export type AdminView = {
  id: number;
  email: string;
  name: string;
  role: AdminRole;
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
  isSuspended: boolean;
  sessionVersion: number;
};

export type AdminPermission = "read" | "write" | "delete" | "super";

export function createAdminSessionToken(
  user: { id: number; sessionVersion: number },
  now = Date.now(),
): string {
  const payload: AdminSessionPayload = {
    adminId: user.id,
    sessionVersion: user.sessionVersion,
    exp: now + ADMIN_SESSION_TTL_SECONDS * 1000,
  };
  return signPayload(payload, env.ADMIN_JWT_SECRET);
}

export function adminCookieHeader(token: string): string {
  const parts = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${ADMIN_SESSION_TTL_SECONDS}`,
  ];
  if (env.ENVIRONMENT === "production") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function clearAdminCookieHeader(): string {
  const parts = [
    `${ADMIN_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    "Max-Age=0",
  ];
  if (env.ENVIRONMENT === "production") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) {
    return null;
  }
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) {
      continue;
    }
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return null;
}

export function toAdminView(user: AdminView): AdminView {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    canRead: user.canRead,
    canWrite: user.canWrite,
    canDelete: user.canDelete,
    isSuspended: user.isSuspended,
    sessionVersion: user.sessionVersion,
  };
}

export async function getAdminFromRequest(request: Request): Promise<AdminView | null> {
  const token = readCookie(request, ADMIN_COOKIE_NAME);
  if (!token) {
    return null;
  }
  const payload = verifySignedPayload<AdminSessionPayload>(token, env.ADMIN_JWT_SECRET);
  if (
    !payload ||
    typeof payload.adminId !== "number" ||
    typeof payload.sessionVersion !== "number" ||
    typeof payload.exp !== "number" ||
    payload.exp < Date.now()
  ) {
    return null;
  }

  const user = await prisma.adminUser.findUnique({
    where: { id: payload.adminId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      canRead: true,
      canWrite: true,
      canDelete: true,
      isSuspended: true,
      sessionVersion: true,
    },
  });

  if (!user || user.isSuspended || user.sessionVersion !== payload.sessionVersion) {
    return null;
  }

  return user;
}

export function hasPermission(admin: AdminView, permission: AdminPermission): boolean {
  if (admin.isSuspended) {
    return false;
  }
  if (admin.role === "SUPER_ADMIN") {
    return true;
  }
  if (permission === "read") {
    return admin.canRead;
  }
  if (permission === "write") {
    return admin.canWrite;
  }
  if (permission === "delete") {
    return admin.canDelete;
  }
  return false;
}

export async function requireAdmin(
  request: Request,
  permission: AdminPermission,
): Promise<AdminView> {
  const admin = await getAdminFromRequest(request);
  if (!admin) {
    throw new ApiError(401, "UNAUTHORIZED", "Admin login required");
  }
  if (!hasPermission(admin, permission)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission for this action");
  }
  return admin;
}

export type AuditInput = {
  adminUserId: number | null;
  action: AuditAction;
  targetType?: string;
  targetId?: number;
  beforeJson?: unknown;
  afterJson?: unknown;
  request: Request;
};

export async function writeAuditLog(input: AuditInput): Promise<void> {
  const userAgent = input.request.headers.get("user-agent");
  await prisma.adminAuditLog.create({
    data: {
      adminUserId: input.adminUserId,
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      beforeJson:
        input.beforeJson === undefined
          ? undefined
          : (input.beforeJson as Prisma.InputJsonValue),
      afterJson:
        input.afterJson === undefined ? undefined : (input.afterJson as Prisma.InputJsonValue),
      ipAddress: getClientIp(input.request),
      approxLocation: getApproxLocation(input.request),
      userAgent,
      deviceLabel: getDeviceLabel(userAgent),
    },
  });
}
