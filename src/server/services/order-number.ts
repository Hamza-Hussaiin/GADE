import { randomInt } from "node:crypto";
import {
  PUBLIC_ORDER_ID_CHARSET,
  PUBLIC_ORDER_ID_PATTERN,
} from "@/lib/order-machine";

/**
 * Public Order IDs for new orders (owner request, 2026-12-18):
 * GADE- plus six random characters from an unambiguous alphabet
 * (no 0, O, 1, I or L), with at least three letters in every
 * code. Allocation checks the existing unique
 * publicId column first and retries collisions a bounded number of
 * times. The database unique constraint remains the final guard.
 * There is no sequential fallback.
 */

export type RandomInt = (min: number, maxExclusive: number) => number;

const secureRandomInt: RandomInt = (min, maxExclusive) =>
  randomInt(min, maxExclusive);

export function generatePublicOrderId(
  nextInt: RandomInt = secureRandomInt,
): string {
  // The owner explicitly wants alphabets in the code: at least
  // three of the six characters must be letters, so a public ID
  // never looks like a plain number. Candidates below that minimum
  // are discarded and generated again.
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let suffix = "";
    for (let i = 0; i < 6; i += 1) {
      const index = nextInt(0, PUBLIC_ORDER_ID_CHARSET.length);
      const character = PUBLIC_ORDER_ID_CHARSET[index];
      if (!character) {
        throw new Error(
          "Public order ID generator returned an invalid index.",
        );
      }
      suffix += character;
    }
    const letters = [...suffix].filter((character) =>
      /[A-Z]/.test(character),
    ).length;
    if (letters < 3) continue;

    const publicId = `GADE-${suffix}`;
    if (!PUBLIC_ORDER_ID_PATTERN.test(publicId)) {
      throw new Error("Public order ID generator returned an invalid ID.");
    }
    return publicId;
  }
  throw new Error("Public order ID generator could not produce a valid ID.");
}

export async function allocatePublicOrderId(
  isTaken: (candidate: string) => Promise<boolean>,
  nextInt: RandomInt = secureRandomInt,
  maxAttempts = 20,
): Promise<string | null> {
  const tried = new Set<string>();
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = generatePublicOrderId(nextInt);
    if (tried.has(candidate)) continue;
    tried.add(candidate);
    if (!(await isTaken(candidate))) return candidate;
  }
  return null;
}
