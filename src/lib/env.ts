import { z } from "zod";

const secret = z.string().min(32, "must be at least 32 characters");

const envSchema = z
  .object({
    ENVIRONMENT: z.enum(["development", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    DATABASE_URL_POOLED: z.string().url(),
    REDIS_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    EXAM_HMAC_SECRET: secret,
    ADMIN_JWT_SECRET: secret,
    CRON_SECRET: secret,
    ALLOWED_ORIGINS: z.string().min(1),
    CDN_UPLOAD_TOKEN: z.string().min(1).optional(),
    CDN_BASE_URL: z.string().url().optional(),
    GEMINI_API_KEY: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.ENVIRONMENT === "production") {
      if (!value.UPSTASH_REDIS_REST_URL || !value.UPSTASH_REDIS_REST_TOKEN) {
        ctx.addIssue({
          code: "custom",
          path: ["UPSTASH_REDIS_REST_URL"],
          message: "Upstash Redis REST URL and token are required in production",
        });
      }
    } else if (!value.REDIS_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["REDIS_URL"],
        message: "REDIS_URL is required in development",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment variables: ${problems}`);
}

export const env: Env = parsed.data;
