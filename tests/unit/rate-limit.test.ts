import { beforeEach, describe, expect, it } from "vitest";
import {
  lockoutRemainingMs,
  RATE_LIMIT,
  recordFailure,
  recordSuccess,
  resetRateLimitStore,
} from "@/server/auth/rate-limit";

// No DATABASE_URL in the test environment, so these exercise the
// in-memory fallback; the DB-backed path shares the same semantics.
const KEY = "login:owner@example.com";
const T0 = 1_700_000_000_000;
const MAX = RATE_LIMIT.MAX_FAILURES;

describe("rate limiter (FR-AUTH-7, audit MAJ-07)", () => {
  beforeEach(() => resetRateLimitStore());

  it("allows attempts below the threshold", async () => {
    for (let i = 0; i < MAX - 1; i += 1) {
      await recordFailure(KEY, MAX, T0 + i * 1000);
    }
    expect(await lockoutRemainingMs(KEY, T0 + 10_000)).toBe(0);
  });

  it("locks at the threshold for the lock duration", async () => {
    for (let i = 0; i < MAX; i += 1) {
      await recordFailure(KEY, MAX, T0 + i * 1000);
    }
    const remaining = await lockoutRemainingMs(KEY, T0 + 10_000);
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(RATE_LIMIT.LOCK_MS);
    expect(await lockoutRemainingMs(KEY, T0 + RATE_LIMIT.LOCK_MS + 10_000)).toBe(0);
  });

  it("forgets failures outside the window", async () => {
    for (let i = 0; i < MAX - 1; i += 1) {
      await recordFailure(KEY, MAX, T0);
    }
    await recordFailure(KEY, MAX, T0 + RATE_LIMIT.WINDOW_MS + 1);
    expect(await lockoutRemainingMs(KEY, T0 + RATE_LIMIT.WINDOW_MS + 2)).toBe(0);
  });

  it("clears state on success", async () => {
    for (let i = 0; i < MAX; i += 1) {
      await recordFailure(KEY, MAX, T0 + i * 1000);
    }
    await recordSuccess(KEY);
    expect(await lockoutRemainingMs(KEY, T0 + 10_000)).toBe(0);
  });

  it("tracks keys independently", async () => {
    for (let i = 0; i < MAX; i += 1) {
      await recordFailure(KEY, MAX, T0 + i * 1000);
    }
    expect(await lockoutRemainingMs("login:other@example.com", T0 + 10_000)).toBe(0);
  });

  it("honours a per-key threshold (IP keys lock later than email keys)", async () => {
    for (let i = 0; i < MAX; i += 1) {
      await recordFailure("login-ip:1.2.3.4", 25, T0 + i * 1000);
    }
    expect(await lockoutRemainingMs("login-ip:1.2.3.4", T0 + 10_000)).toBe(0);
    for (let i = 0; i < 20; i += 1) {
      await recordFailure("login-ip:1.2.3.4", 25, T0 + 20_000 + i * 1000);
    }
    expect(await lockoutRemainingMs("login-ip:1.2.3.4", T0 + 50_000)).toBeGreaterThan(0);
  });
});
