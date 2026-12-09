import { describe, expect, it } from "vitest";
import {
  canTransition,
  customerCanCancel,
  findStepBackTransition,
  findTransition,
  formatOrderNumber,
  nextStatuses,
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

  it("formats human-readable numbers (FR-ORD-1)", () => {
    expect(formatOrderNumber(1)).toBe("GADE-000001");
    expect(formatOrderNumber(123)).toBe("GADE-000123");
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
