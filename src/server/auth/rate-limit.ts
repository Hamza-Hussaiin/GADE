/**
 * In-memory attempt limiter for the sensitive auth endpoints
 * (FR-AUTH-7, final slice): after MAX_FAILURES failed attempts for a
 * key (email or IP) inside WINDOW_MS, the key locks for LOCK_MS.
 *
 * State is per process, which matches the single-instance deployment
 * at launch; the interface is deliberately tiny so a shared store can
 * replace the Map later without touching callers. Time is injectable
 * for tests.
 */

export const RATE_LIMIT = {
  MAX_FAILURES: 5,
  WINDOW_MS: 15 * 60 * 1000,
  LOCK_MS: 15 * 60 * 1000,
} as const;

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

/** Milliseconds of lockout remaining for the key (0 = allowed). */
export function lockoutRemainingMs(key: string, now: number = Date.now()): number {
  const entry = store.get(key);
  if (!entry) return 0;
  return Math.max(0, entry.lockedUntil - now);
}

export function recordFailure(key: string, now: number = Date.now()): void {
  const entry = entryFor(key);
  entry.failures = entry.failures.filter((at) => now - at < RATE_LIMIT.WINDOW_MS);
  entry.failures.push(now);
  if (entry.failures.length >= RATE_LIMIT.MAX_FAILURES) {
    entry.lockedUntil = now + RATE_LIMIT.LOCK_MS;
    entry.failures = [];
  }
}

export function recordSuccess(key: string): void {
  store.delete(key);
}

/** Test hook: clear all limiter state. */
export function resetRateLimitStore(): void {
  store.clear();
}
