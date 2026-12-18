import { describe, expect, it } from "vitest";
import {
  auditActionLabel,
  auditEntityLabel,
  describeAuditChange,
} from "@/lib/audit-format";

/**
 * Audit log readability (admin polish, 2026-12-19): every recorded
 * action type renders plain lines, never raw JSON.
 */

const CASES: Array<{
  action: string;
  oldValue: unknown;
  newValue: unknown;
  expectLine: string;
}> = [
  { action: "order.transition", oldValue: { status: "pending" }, newValue: { status: "canceled" }, expectLine: "Status: Pending → Canceled" },
  { action: "order.transition", oldValue: { status: "shipped" }, newValue: { status: "packed", correction: true }, expectLine: "Correction of a mistake. No email was sent." },
  { action: "order.illegal_transition", oldValue: { from: "delivered" }, newValue: { to: "pending" }, expectLine: "The change was refused" },
  { action: "user.delete", oldValue: { email: "qa@example.com", name: "QA Test", role: "customer", status: "active" }, newValue: null, expectLine: "Email: qa@example.com" },
  { action: "staff.create", oldValue: null, newValue: { email: "s@gade.test", role: "staff", permissions: { "orders.view": true, "orders.process": true } }, expectLine: "Permissions: View orders, Process orders" },
  { action: "staff.status", oldValue: { status: "active" }, newValue: { status: "suspended" }, expectLine: "Status: Active → Suspended" },
  { action: "staff.permissions", oldValue: { permissions: { "orders.view": true } }, newValue: { permissions: { "orders.view": true, "reviews.moderate": true } }, expectLine: "Permissions added: Moderate reviews" },
  { action: "customer.signup", oldValue: null, newValue: { email: "ali@example.com" }, expectLine: "Email: ali@example.com" },
  { action: "auth.totp_enabled", oldValue: null, newValue: null, expectLine: "Recorded" },
  { action: "user.change_password", oldValue: null, newValue: null, expectLine: "Recorded" },
  { action: "brand.settings.update", oldValue: { email: "old@gadepk.com", phase: "coming_soon" }, newValue: { email: "gade.official01@gmail.com", phase: "live", whatsapp: "923001896186" }, expectLine: "Site phase: Coming soon → Live" },
  { action: "brand.logo.upload", oldValue: null, newValue: { url: "https://res.cloudinary.com/x/logo.png" }, expectLine: "File: logo.png" },
  { action: "settings.checkout", oldValue: null, newValue: { allowGuestCheckout: false, codFeePaisa: 0, freeShippingThresholdPaisa: 500000 }, expectLine: "Free delivery above: PKR 5,000" },
  { action: "shipping.zone_create", oldValue: null, newValue: { name: "Nationwide", feePaisa: 25000, isActive: true }, expectLine: "Delivery fee: PKR 250" },
  { action: "product.update", oldValue: { name: "Tee", discountPercent: 0 }, newValue: { name: "Tee", discountPercent: 15 }, expectLine: "Discount: None → 15% off" },
  { action: "product.deactivate", oldValue: { isActive: true }, newValue: { isActive: false }, expectLine: "Shown on store: Yes → No" },
  { action: "product.variant.update", oldValue: { sku: "TEE-BLK-M", pricePaisa: 200000 }, newValue: { sku: "TEE-BLK-M", pricePaisa: 220000 }, expectLine: "Price: PKR 2,000 → PKR 2,200" },
  { action: "product.image.colour", oldValue: { colour: null }, newValue: { colour: "Black" }, expectLine: "Colour: Not set → Black" },
  { action: "category.create", oldValue: null, newValue: { name: "Clothing", slug: "clothing", parentId: null }, expectLine: "Name: Clothing" },
  { action: "inventory.set", oldValue: null, newValue: { target: 40, stock: 40, note: null }, expectLine: "Stock set to: 40" },
  { action: "inventory.adjust", oldValue: null, newValue: { delta: -3, reason: "damaged", note: "Water damage", stock: 37 }, expectLine: "Adjustment: -3" },
  { action: "review.create", oldValue: null, newValue: { productId: "cmx12345678901234567890", rating: 5 }, expectLine: "Rating: 5 of 5 stars" },
  { action: "review.hide", oldValue: { status: "approved" }, newValue: { status: "rejected" }, expectLine: "Status: Published → Hidden" },
  { action: "review.delete", oldValue: { status: "approved", rating: 1 }, newValue: null, expectLine: "Rating: 1 of 5 stars" },
  { action: "page.update", oldValue: null, newValue: { title: "About GADE" }, expectLine: "Title: About GADE" },
  { action: "return.refunded", oldValue: null, newValue: { orderId: "cmx12345678901234567890" }, expectLine: "Saved with no visible value change." },
  { action: "unknown.future_action", oldValue: { someField: "before" }, newValue: { someField: "after" }, expectLine: "Some field: before → after" },
];

describe("audit log formatting", () => {
  it.each(CASES)("$action renders readable lines", ({ action, oldValue, newValue, expectLine }) => {
    const lines = describeAuditChange({ action, oldValue, newValue });
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).toContain(expectLine);
    for (const line of lines) {
      expect(line).not.toContain("{");
      expect(line).not.toContain("}");
      expect(line).not.toContain('":');
    }
  });

  it("labels actions and entities in words", () => {
    expect(auditActionLabel("order.transition")).toBe("Order status changed");
    expect(auditActionLabel("user.delete")).toBe("Account deleted");
    expect(auditActionLabel("brand.new_thing")).toBe("Brand new thing");
    expect(auditEntityLabel("product_variant")).toBe("Variant");
    expect(auditEntityLabel("shipping_zone")).toBe("Shipping zone");
  });

  it("shortens very long values instead of overflowing", () => {
    const lines = describeAuditChange({
      action: "page.update",
      oldValue: null,
      newValue: { title: "x".repeat(500) },
    });
    expect(lines[0].length).toBeLessThan(100);
  });
});
