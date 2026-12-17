import { describe, expect, it } from "vitest";
import {
  canTransition,
  customerCanCancel,
  findStepBackTransition,
  findTransition,
  formatInternalOrderNumber,
  formatPublicOrderId,
  nextStatuses,
  parseOrderNumberSearch,
  stepBackStatuses,
} from "@/lib/order-machine";

describe("order state machine (PRD section 6)", () => {
  it("allows the COD happy path for staff", () => {
    expect(canTransition("pending", "confirmed", "staff")).toBe(true);
    expect(canTransition("confirmed", "packed", "staff")).toBe(true);
    expect(canTransition("packed", "shipped", "staff")).toBe(true);
    expect(canTransition("shipped", "delivered", "staff")).toBe(true);
  });

  it("requires courier + tracking to ship (FR-ORD-5)", () => {
    expect(findTransition("packed", "shipped", "staff")?.requires).toEqual([
      "courier",
      "tracking",
    ]);
  });

  it("rejects illegal jumps", () => {
    expect(canTransition("pending", "shipped", "staff")).toBe(false);
    expect(canTransition("delivered", "packed", "staff")).toBe(false);
    expect(canTransition("canceled", "confirmed", "staff")).toBe(false);
    expect(canTransition("shipped", "canceled", "staff")).toBe(false);
  });

  it("lets customers cancel only before packing (FR-ORD-7)", () => {
    expect(customerCanCancel("pending")).toBe(true);
    expect(customerCanCancel("confirmed")).toBe(true);
    expect(customerCanCancel("packed")).toBe(false);
    expect(canTransition("packed", "canceled", "customer")).toBe(false);
  });

  it("gates staff moves behind the right permissions", () => {
    expect(findTransition("pending", "canceled", "staff")?.permission).toBe("orders.cancel");
    expect(findTransition("pending", "confirmed", "staff")?.permission).toBe("orders.process");
    expect(findTransition("return_requested", "refunded", "staff")?.permission).toBe("orders.refund");
  });

  it("supports the return path", () => {
    expect(canTransition("delivered", "return_requested", "customer")).toBe(true);
    expect(nextStatuses("return_requested", "staff")).toEqual(["refunded", "delivered"]);
  });

  it("formats internal numbers and public IDs separately (FR-ORD-1)", () => {
    expect(formatInternalOrderNumber(9)).toBe("000009");
    expect(formatInternalOrderNumber(10)).toBe("000010");
    expect(
      formatPublicOrderId({ internalNumber: 9, publicId: null }),
    ).toBe("GADE-000009");
    expect(
      formatPublicOrderId({ internalNumber: 10, publicId: "GADE-7K4P9X" }),
    ).toBe("GADE-7K4P9X");
  });

  it("parses admin searches by public ID, internal number and legacy format", () => {
    expect(parseOrderNumberSearch("GADE-7K4P9X")).toEqual({
      kind: "publicId",
      publicId: "GADE-7K4P9X",
    });
    expect(parseOrderNumberSearch(" gade-7k4p9x ")).toEqual({
      kind: "publicId",
      publicId: "GADE-7K4P9X",
    });
    expect(parseOrderNumberSearch("7K4P9X")).toEqual({
      kind: "publicId",
      publicId: "GADE-7K4P9X",
    });
    expect(parseOrderNumberSearch("000010")).toEqual({
      kind: "internalNumber",
      internalNumber: 10,
    });
    expect(parseOrderNumberSearch("10")).toEqual({
      kind: "internalNumber",
      internalNumber: 10,
    });
    expect(parseOrderNumberSearch("GADE-000009")).toEqual({
      kind: "internalNumber",
      internalNumber: 9,
    });
    expect(parseOrderNumberSearch("GADE 000009")).toEqual({
      kind: "internalNumber",
      internalNumber: 9,
    });
    expect(parseOrderNumberSearch("GADE-0O1IL2")).toBeNull();
    expect(parseOrderNumberSearch("Ayesha")).toBeNull();
  });
  it("allows one step back along the forward chain (order status safety slice)", () => {
    expect(findStepBackTransition("confirmed", "pending")?.permission).toBe("orders.process");
    expect(findStepBackTransition("packed", "confirmed")?.permission).toBe("orders.process");
    expect(findStepBackTransition("shipped", "packed")?.permission).toBe("orders.process");
    expect(stepBackStatuses("packed")).toEqual(["confirmed"]);
    expect(stepBackStatuses("pending")).toEqual([]);
  });

  it("never steps back from a final state", () => {
    expect(findStepBackTransition("delivered", "shipped")).toBeNull();
    expect(findStepBackTransition("canceled", "confirmed")).toBeNull();
    expect(findStepBackTransition("refunded", "delivered")).toBeNull();
    expect(findStepBackTransition("pending", "canceled")).toBeNull();
    expect(stepBackStatuses("delivered")).toEqual([]);
    expect(stepBackStatuses("canceled")).toEqual([]);
    expect(stepBackStatuses("refunded")).toEqual([]);
    // A step back is not a forward move and never appears in the
    // forward options, so the confirm panel cannot offer it as one.
    expect(canTransition("packed", "confirmed", "staff")).toBe(false);
    expect(nextStatuses("packed", "staff")).toEqual(["canceled", "shipped"]);
  });
});
