import { errorResponse } from "@/lib/api";

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    return errorResponse(error);
  }
}

export function parsePositiveInt(value: string): number {
  if (!/^\d+$/.test(value)) {
    return Number.NaN;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return Number.NaN;
  }
  return parsed;
}
