import { headers } from "next/headers";
import { getDb } from "@/server/db";

/**
 * Attempt limiter for the sensitive auth endpoints (FR-AUTH-7).
 *
 * Audit MAJ-07 rework: counters live in the `rate_limit_counters`
 * table so limits hold across serverless instances (the old
 * per-process Map diluted the lockout to near-nothing in any
 * multi-instance deployment). Callers key attempts by email AND by
 * client IP, so locking targets the attacker, not the victim's
 * account. The in-memory Map remains only as a fallback for the
 * no-database preview mode. Time is injectable for tests.
 */

export const RATE_LIMIT = {
  MAX_FAILURES: 5,
  WINDOW_MS: 15 * 60 * 1000,
  LOCK_MS: 15 * 60 * 1000,
} as const;

/* ------------------------- in-memory fallback ------------------------ */

interface Entry {
  failures: number[];
  lockedUntil: number;
}

const store = new Map<string, Entry>();

function entryFor(key: string): Entry {
  let entry = store.get(key);
  if (!entry) {
    entry = { failures: [], lockedUntil: 0 };
    store.set(key, entry);
  }
  return entry;
}

function memoryLockoutRemainingMs(key: string, now: number): number {
  const entry = store.get(key);
  if (!entry) return 0;
  return Math.max(0, entry.lockedUntil - now);
}

function memoryRecordFailure(key: string, maxFailures: number, now: number): void {
  const entry = entryFor(key);
  entry.failures = entry.failures.filter((at) => now - at < RATE_LIMIT.WINDOW_MS);
  entry.failures.push(now);
  if (entry.failures.length >= maxFailures) {
    entry.lockedUntil = now + RATE_LIMIT.LOCK_MS;
    entry.failures = [];
  }
}

/* ------------------------------ database ----------------------------- */

/** Milliseconds of lockout remaining for the key (0 = allowed). */
export async function lockoutRemainingMs(
  key: string,
  now: number = Date.now(),
): Promise<number> {
  const db = getDb();
  if (!db) return memoryLockoutRemainingMs(key, now);
  try {
    const row = await db.rateLimitCounter.findUnique({ where: { key } });
    if (!row?.lockedUntil) return 0;
    return Math.max(0, row.lockedUntil.getTime() - now);
  } catch {
    return memoryLockoutRemainingMs(key, now);
  }
}

export async function recordFailure(
  key: string,
  maxFailures: number = RATE_LIMIT.MAX_FAILURES,
  now: number = Date.now(),
): Promise<void> {
  const db = getDb();
  if (!db) {
    memoryRecordFailure(key, maxFailures, now);
    return;
  }
  try {
    // Opportunistic cleanup so attacker-chosen keys cannot grow the
    // table without bound (roughly 1 in 100 failure writes).
    if (Math.random() < 0.01) {
      const stale = new Date(now - 24 * 60 * 60 * 1000);
      await db.rateLimitCounter.deleteMany({
        where: { windowStart: { lt: stale }, lockedUntil: { lt: stale } },
      });
    }
    const row = await db.rateLimitCounter.findUnique({ where: { key } });
    if (!row) {
      await db.rateLimitCounter.create({
        data: { key, failures: 1, windowStart: new Date(now) },
      });
      return;
    }
    if (row.lockedUntil && row.lockedUntil.getTime() > now) return;
    if (now - row.windowStart.getTime() >= RATE_LIMIT.WINDOW_MS) {
      await db.rateLimitCounter.update({
        where: { key },
        data: { failures: 1, windowStart: new Date(now), lockedUntil: null },
      });
      return;
    }
    const failures = row.failures + 1;
    await db.rateLimitCounter.update({
      where: { key },
      data:
        failures >= maxFailures
          ? { failures: 0, lockedUntil: new Date(now + RATE_LIMIT.LOCK_MS) }
          : { failures },
    });
  } catch {
    memoryRecordFailure(key, maxFailures, now);
  }
}

export async function recordSuccess(key: string): Promise<void> {
  store.delete(key);
  const db = getDb();
  if (!db) return;
  try {
    await db.rateLimitCounter.deleteMany({ where: { key } });
  } catch {
    // Best effort: a stale counter expires with its window anyway.
  }
}

/** The client IP for limiter keys (first hop of x-forwarded-for). */
export async function getClientIp(): Promise<string> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
    return h.get("x-real-ip") ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** Test hook: clear all in-memory limiter state. */
export function resetRateLimitStore(): void {
  store.clear();
}
