import "server-only";
import { z } from "zod";

export { publicEnv } from "./env-public";

/**
 * Server-only environment variables. Importing this file from a client
 * component is a TypeScript + bundler error thanks to `import "server-only"`.
 *
 * We validate at boot so a misconfigured env fails fast instead of crashing
 * on first request.
 */
const ServerEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  GEMINI_API_KEY: z.string().min(10).optional(),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  GMAIL_TOKEN_ENC_KEY: z.string().min(32).optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().url().optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  IL_ALLOCATION_THRESHOLD_CUTOVER: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .default("2026-06-01"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = ServerEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // Surface a single readable error instead of Zod's tree dump.
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid server env: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

