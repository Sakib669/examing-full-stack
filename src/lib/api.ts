import { NextResponse } from "next/server";
import type { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers?: HeadersInit,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function jsonOk<T>(data: T, init?: { status?: number; headers?: HeadersInit }): NextResponse {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: init?.headers,
  });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  headers?: HeadersInit,
): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return jsonError(error.status, error.code, error.message, error.headers);
  }
  console.error("Unhandled API error", error);
  return jsonError(500, "INTERNAL_ERROR", "Something went wrong");
}

export async function readJson<TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
      .join("; ");
    throw new ApiError(400, "VALIDATION_ERROR", detail);
  }
  return parsed.data;
}

export function parseQuery<TSchema extends z.ZodType>(request: Request, schema: TSchema): z.infer<TSchema> {
  const url = new URL(request.url);
  const raw: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    raw[key] = value;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "query"}: ${issue.message}`)
      .join("; ");
    throw new ApiError(400, "VALIDATION_ERROR", detail);
  }
  return parsed.data;
}

// ponytail: off Vercel every caller shares "local". Per-IP limits need Vercel's
// own header (VERCEL=1). Client X-Forwarded-For is spoofable, so it is ignored.
export function trustedClientIp(get: (name: string) => string | null): string {
  if (process.env.VERCEL) {
    const vercel = get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercel) {
      return vercel.slice(0, 200);
    }
    const real = get("x-real-ip")?.trim();
    if (real) {
      return real.slice(0, 200);
    }
  }
  return "local";
}

export function getClientIp(request: Request): string {
  return trustedClientIp((name) => request.headers.get(name));
}

export function getApproxLocation(request: Request): string | null {
  const city = request.headers.get("x-vercel-ip-city");
  const country = request.headers.get("x-vercel-ip-country");
  const parts = [city, country].filter(Boolean);
  return parts.length > 0 ? decodeURIComponent(parts.join(", ")) : null;
}

export function getDeviceLabel(userAgent: string | null): string | null {
  if (!userAgent) {
    return null;
  }
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Chrome\//.test(userAgent)
      ? "Chrome"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "Browser";
  const os = /Android/.test(userAgent)
    ? "Android"
    : /iPhone|iPad/.test(userAgent)
      ? "iOS"
      : /Windows/.test(userAgent)
        ? "Windows"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${os}`;
}
