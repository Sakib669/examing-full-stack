import { z } from "zod";

export function isMediaUrl(value: string): boolean {
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("..");
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const mediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(isMediaUrl, "Must be an absolute http(s) URL or a local /uploads path");
