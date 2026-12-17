import { describe, expect, it, vi } from "vitest";
import { PUBLIC_ORDER_ID_CHARSET } from "@/lib/order-machine";
import {
  allocatePublicOrderId,
  generatePublicOrderId,
} from "@/server/services/order-number";

function indexesFor(suffix: string): number[] {
  return [...suffix].map((character) =>
    PUBLIC_ORDER_ID_CHARSET.indexOf(character),
  );
}

describe("public order IDs", () => {
  it("uses GADE- plus six unambiguous random characters", () => {
    expect(PUBLIC_ORDER_ID_CHARSET).toBe(
      "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
    );
    expect(PUBLIC_ORDER_ID_CHARSET).not.toMatch(/[0O1IL]/);

    const bounds: Array<[number, number]> = [];
    const indexes = indexesFor("7K4P9X");
    const publicId = generatePublicOrderId((min, maxExclusive) => {
      bounds.push([min, maxExclusive]);
      return indexes.shift()!;
    });

    expect(publicId).toBe("GADE-7K4P9X");
    expect(publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
    expect(bounds).toEqual(Array.from({ length: 6 }, () => [0, 31]));
  });

  it("generates valid IDs from the secure default generator", () => {
    for (let i = 0; i < 100; i += 1) {
      const publicId = generatePublicOrderId();
      expect(publicId).toMatch(/^GADE-[A-HJ-KM-NP-Z2-9]{6}$/);
      expect(publicId.slice("GADE-".length).replace(/[^A-Z]/g, "").length)
        .toBeGreaterThanOrEqual(3);
    }
  });

  it("discards all digit and mostly digit candidates", () => {
    const indexes = [
      ...indexesFor("234567"),
      ...indexesFor("7K4P92"),
      ...indexesFor("7K4P9X"),
    ];
    expect(generatePublicOrderId(() => indexes.shift()!)).toBe(
      "GADE-7K4P9X",
    );
    expect(indexes).toHaveLength(0);
  });

  it("rejects an invalid generator result instead of using it", () => {
    expect(() => generatePublicOrderId(() => -1)).toThrow("invalid index");
    expect(() => generatePublicOrderId(() => 31)).toThrow("invalid index");
  });

  it("retries when generated candidates collide with existing orders", async () => {
    const indexes = [
      ...indexesFor("7K4P9X"),
      ...indexesFor("7K4P9X"),
      ...indexesFor("8M3Q7Z"),
    ];
    const isTaken = vi.fn(
      async (candidate: string) => candidate === "GADE-7K4P9X",
    );

    await expect(
      allocatePublicOrderId(isTaken, () => indexes.shift()!),
    ).resolves.toBe("GADE-8M3Q7Z");
    expect(isTaken).toHaveBeenCalledTimes(2);
  });

  it("returns null after bounded collisions rather than falling back", async () => {
    const indexes = [
      ...indexesFor("7K4P9X"),
      ...indexesFor("8M3Q7Z"),
      ...indexesFor("9N4R8A"),
    ];
    const isTaken = vi.fn(async () => true);

    await expect(
      allocatePublicOrderId(isTaken, () => indexes.shift()!, 3),
    ).resolves.toBeNull();
    expect(isTaken).toHaveBeenCalledTimes(3);
  });
});
