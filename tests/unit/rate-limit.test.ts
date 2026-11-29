import { beforeEach, describe, expect, it } from "vitest";
import {
  lockoutRemainingMs,
  RATE_LIMIT,
  recordFailure,
  recordSuccess,
  resetRateLimitStore,
} from "@/server/auth/rate-limit";

const KEY = "login:owner@example.com";
const T0 = 1_700_000_000_000;

describe("rate limiter (FR-AUTH-7)", () => {
  beforeEach(() => resetRateLimitStore());

  it("allows attempts below the threshold", () => {
    for (let i = 0; i < RATE_LIMIT.MAX_FAILURES - 1; i += 1) {
      recordFailure(KEY, T0 + i * 1000);
    }
    expect(lockoutRemainingMs(KEY, T0 + 10_000)).toBe(0);
  });

  it("locks at the threshold for the lock duration", () => {
    for (let i = 0; i < RATE_LIMIT.MAX_FAILURES; i += 1) {
      recordFailure(KEY, T0 + i * 1000);
    }
    const remaining = lockoutRemainingMs(KEY, T0 + 10_000);
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(RATE_LIMIT.LOCK_MS);
    expect(lockoutRemainingMs(KEY, T0 + RATE_LIMIT.LOCK_MS + 10_000)).toBe(0);
  });

  it("forgets failures outside the window", () => {
    for (let i = 0; i < RATE_LIMIT.MAX_FAILURES - 1; i += 1) {
      recordFailure(KEY, T0);
    }
    recordFailure(KEY, T0 + RATE_LIMIT.WINDOW_MS + 1);
    expect(lockoutRemainingMs(KEY, T0 + RATE_LIMIT.WINDOW_MS + 2)).toBe(0);
  });

  it("clears state on success", () => {
    for (let i = 0; i < RATE_LIMIT.MAX_FAILURES; i += 1) {
      recordFailure(KEY, T0 + i * 1000);
    }
    recordSuccess(KEY);
    expect(lockoutRemainingMs(KEY, T0 + 10_000)).toBe(0);
  });

  it("tracks keys independently", () => {
    for (let i = 0; i < RATE_LIMIT.MAX_FAILURES; i += 1) {
      recordFailure(KEY, T0 + i * 1000);
    }
    expect(lockoutRemainingMs("login:other@example.com", T0 + 10_000)).toBe(0);
  });
});
