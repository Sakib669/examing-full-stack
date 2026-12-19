import { ApiError } from "@/lib/api";
import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";

export function requireCronSecret(request: Request): void {
  const header = request.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
  const candidate = bearer ?? request.headers.get("x-cron-secret")?.trim() ?? "";
  if (!candidate || !safeEqual(candidate, env.CRON_SECRET)) {
    throw new ApiError(401, "UNAUTHORIZED", "Cron secret is missing or invalid");
  }
}
