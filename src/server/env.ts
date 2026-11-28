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
  /** From address for transactional email (defaults to SMTP_USER). */
  EMAIL_FROM: z.string().min(1).optional(),
  /** SMTP server for real email delivery (Gmail: smtp.gmail.com). */
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.string().min(1).optional(),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASS: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (!cached) {
    cached = envSchema.parse(process.env);
  }
  return cached;
}

/** True when a DATABASE_URL is configured. Never throws. */
export function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL);
}
