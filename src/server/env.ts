import { z } from "zod";

/**
 * Environment validation (slice S0.3).
 *
 * Deliberately lazy: importing this module never throws, so the Phase 1
 * page can be statically generated and rendered without a database.
 * Call `getEnv()` from server code that actually needs a value; it parses
 * and caches on first use. Every variable is optional at this stage —
 * DATABASE_URL becomes required by the slices that talk to the database,
 * and SESSION_SECRET by M1 (auth).
 */
const envSchema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(1).optional(),
  SUPER_ADMIN_EMAIL: z.string().min(1).optional(),
  SUPER_ADMIN_PASSWORD: z.string().min(1).optional(),
  /** Optional phase override: "coming_soon" | "live". */
  SITE_PHASE: z.enum(["coming_soon", "live"]).optional(),
  /** Public base URL used to build links in emails. */
  APP_URL: z.string().min(1).optional(),
  /** From address for transactional email, on the verified domain. */
  EMAIL_FROM: z.string().min(1).optional(),
  /** Resend API key for real email delivery (resend.com). */
  RESEND_API_KEY: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (!cached) {
    cached = envSchema.parse(process.env);
    // Fail fast in production (audit MIN-29 / CRIT-01): a deploy missing
    // its database URL or a strong session secret must refuse to serve
    // rather than degrade per-request or sign tokens with a weak key.
    if (process.env.NODE_ENV === "production") {
      if (!cached.DATABASE_URL) {
        throw new Error("DATABASE_URL is required in production.");
      }
      if (!cached.SESSION_SECRET || cached.SESSION_SECRET.length < 32) {
        throw new Error(
          "SESSION_SECRET is required in production and must be at least 32 characters.",
        );
      }
    }
  }
  return cached;
}

/** True when a DATABASE_URL is configured. Never throws. */
export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL);
}
