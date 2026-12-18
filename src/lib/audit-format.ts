import { formatPKR } from "@/lib/money";
import { ORDER_STATUS_LABELS } from "@/lib/order-machine";

/**
 * Human readable audit log formatting (admin polish, 2026-12-19).
 *
 * The audit page used to print raw JSON, which wrapped mid word and
 * meant nothing to the owner. These pure helpers turn each recorded
 * action and its old/new payloads into plain lines such as
 * "Status: Pending → Canceled". Unknown shapes fall back to readable
 * "Label: old → new" lines. Output never contains JSON braces or
 * quoted keys, and long values are shortened so a row can never
 * blow out the table.
 */

export const PERMISSION_LABELS: Record<string, string> = {
  "brand.manage": "Brand settings",
  "staff.manage": "Staff accounts",
  "audit.view": "Audit log",
  "analytics.view": "Analytics",
  "orders.view": "View orders",
  "orders.process": "Process orders",
  "orders.cancel": "Cancel orders",
  "orders.refund": "Refund orders",
  "catalog.manage": "Products",
  "categories.manage": "Categories",
  "inventory.manage": "Inventory",
  "reviews.moderate": "Moderate reviews",
  "settings.manage": "Shipping and checkout settings",
};

const ACTION_LABELS: Record<string, string> = {
  "order.transition": "Order status changed",
  "order.illegal_transition": "Order status change refused",
  "return.refunded": "Return refunded",
  "return.declined": "Return declined",
  "user.delete": "Account deleted",
  "staff.create": "Staff account created",
  "staff.status": "Staff account status changed",
  "staff.permissions": "Staff permissions changed",
  "customer.signup": "Customer signed up",
  "auth.totp_enabled": "Two factor sign in turned on",
  "auth.totp_disabled": "Two factor sign in turned off",
  "auth.totp_recovery_used": "Two factor recovery code used",
  "user.change_password": "Password changed",
  "user.reset_password": "Password reset",
  "brand.settings.update": "Brand settings updated",
  "brand.logo.upload": "Logo uploaded",
  "brand.logo.rollback": "Logo restored",
  "brand.home_video.upload": "Home video uploaded",
  "brand.home_video.delete": "Home video removed",
  "brand.hero_text.save": "Home heading updated",
  "brand.hero_image.upload": "Home picture uploaded",
  "brand.hero_image.delete": "Home picture removed",
  "settings.checkout": "Checkout settings updated",
  "shipping.zone_create": "Shipping zone created",
  "shipping.zone_update": "Shipping zone updated",
  "shipping.zone_delete": "Shipping zone deleted",
  "category.create": "Category created",
  "category.update": "Category updated",
  "category.activate": "Category shown on store",
  "category.deactivate": "Category hidden from store",
  "product.create": "Product created",
  "product.update": "Product updated",
  "product.activate": "Product shown on store",
  "product.deactivate": "Product hidden from store",
  "product.variant.create": "Variant added",
  "product.variant.update": "Variant updated",
  "product.variant.remove": "Variant removed",
  "product.image.upload": "Product picture uploaded",
  "product.image.delete": "Product picture removed",
  "product.image.colour": "Picture colour tag changed",
  "product.image.reorder": "Product pictures reordered",
  "product.size_chart.upload": "Size chart uploaded",
  "product.size_chart.delete": "Size chart removed",
  "product.video.upload": "Product video uploaded",
  "product.video.delete": "Product video removed",
  "inventory.set": "Stock set",
  "inventory.adjust": "Stock adjusted",
  "review.create": "Review written",
  "review.update": "Review edited",
  "review.hide": "Review hidden",
  "review.unhide": "Review published",
  "review.delete": "Review deleted",
  "page.update": "Page updated",
  "page.restore": "Page version restored",
};

const ENTITY_LABELS: Record<string, string> = {
  order: "Order",
  user: "Account",
  product: "Product",
  product_variant: "Variant",
  product_image: "Product picture",
  category: "Category",
  review: "Review",
  page: "Page",
  brand: "Brand",
  brand_asset: "Brand picture",
  site_setting: "Store settings",
  shipping_zone: "Shipping zone",
  return_request: "Return request",
};

const FIELD_LABELS: Record<string, string> = {
  status: "Status",
  from: "From",
  to: "To",
  name: "Name",
  slug: "Web address",
  title: "Title",
  email: "Email",
  contactEmail: "Contact email",
  role: "Role",
  phase: "Site phase",
  whatsapp: "WhatsApp",
  instagramUrl: "Instagram",
  facebookUrl: "Facebook",
  heroText: "Home heading",
  isActive: "Shown on store",
  discountPercent: "Discount",
  pricePaisa: "Price",
  feePaisa: "Delivery fee",
  codFeePaisa: "Cash on delivery fee",
  freeShippingThresholdPaisa: "Free delivery above",
  allowGuestCheckout: "Guest checkout",
  sku: "SKU",
  colour: "Colour",
  rating: "Rating",
  stock: "Stock after change",
  target: "Stock set to",
  delta: "Adjustment",
  reason: "Reason",
  note: "Note",
  url: "File",
  parentId: "Parent category",
  productId: "Product",
  orderId: "Order",
  versionId: "Version",
};

const USER_STATUS_LABELS: Record<string, string> = {
  active: "Active",
  suspended: "Suspended",
  deactivated: "Deactivated",
};

const REVIEW_STATUS_LABELS: Record<string, string> = {
  approved: "Published",
  rejected: "Hidden",
  pending: "Waiting",
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super Admin",
  staff: "Staff",
  customer: "Customer",
};

function prettify(value: string): string {
  const words = value.replace(/[._]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? prettify(action);
}

export function auditEntityLabel(entity: string): string {
  return ENTITY_LABELS[entity] ?? prettify(entity);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function shorten(text: string, max = 72): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** One payload value as plain words. Never returns JSON. */
export function formatAuditValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not set";
  if (typeof value === "boolean") {
    if (key === "isActive") return value ? "Yes" : "No";
    if (key === "allowGuestCheckout") return value ? "Allowed" : "Not allowed";
    return value ? "Yes" : "No";
  }
  if (typeof value === "number") {
    if (key.endsWith("Paisa")) return formatPKR(value);
    if (key === "discountPercent") return value === 0 ? "None" : `${value}% off`;
    if (key === "rating") return `${value} of 5 stars`;
    if (key === "delta") return value > 0 ? `+${value}` : `${value}`;
    return String(value);
  }
  if (typeof value === "string") {
    if (key === "status" || key === "from" || key === "to") {
      return (
        ORDER_STATUS_LABELS[value as keyof typeof ORDER_STATUS_LABELS] ??
        USER_STATUS_LABELS[value] ??
        REVIEW_STATUS_LABELS[value] ??
        prettify(value)
      );
    }
    if (key === "phase") return value === "live" ? "Live" : "Coming soon";
    if (key === "role") return ROLE_LABELS[value] ?? prettify(value);
    if (key === "url") {
      const file = value.split("/").filter(Boolean).pop() ?? value;
      return shorten(file);
    }
    if (/^https?:\/\//.test(value)) {
      return shorten(value.replace(/^https?:\/\/(www\.)?/, ""));
    }
    if (/^[a-z0-9]{20,}$/.test(value)) return "Recorded";
    return shorten(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "None";
    return shorten(value.map((item) => formatAuditValue(key, item)).join(", "));
  }
  if (isRecord(value)) {
    const parts = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .map(([itemKey, item]) => `${fieldLabel(itemKey)}: ${formatAuditValue(itemKey, item)}`);
    return parts.length > 0 ? shorten(parts.join(" · "), 110) : "None";
  }
  return shorten(String(value));
}

function fieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[._]+/g, " ")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function permissionLines(
  oldValue: unknown,
  newValue: unknown,
  hadBefore = true,
): string[] {
  const before = isRecord(oldValue) ? oldValue : {};
  const after = isRecord(newValue) ? newValue : {};
  const granted = (flags: Record<string, unknown>, key: string) =>
    flags[key] === true;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const added: string[] = [];
  const removed: string[] = [];
  const current: string[] = [];
  for (const key of keys) {
    const label = PERMISSION_LABELS[key] ?? prettify(key);
    if (granted(after, key)) current.push(label);
    if (granted(after, key) && !granted(before, key)) added.push(label);
    if (!granted(after, key) && granted(before, key)) removed.push(label);
  }
  const lines: string[] = [];
  if (!hadBefore) {
    lines.push(
      current.length > 0
        ? `Permissions: ${current.join(", ")}`
        : "Permissions: none",
    );
    return lines;
  }
  if (added.length > 0) lines.push(`Permissions added: ${added.join(", ")}`);
  if (removed.length > 0) lines.push(`Permissions removed: ${removed.join(", ")}`);
  if (lines.length === 0) {
    lines.push(
      current.length > 0
        ? `Permissions: ${current.join(", ")}`
        : "Permissions: none",
    );
  }
  return lines;
}

/**
 * Plain lines describing one audit entry change. Returns at least
 * one line for every entry, including payload free events such as
 * a password change.
 */
export function describeAuditChange(entry: {
  action: string;
  oldValue: unknown;
  newValue: unknown;
}): string[] {
  const oldRecord = isRecord(entry.oldValue) ? entry.oldValue : null;
  const newRecord = isRecord(entry.newValue) ? entry.newValue : null;

  if (!oldRecord && !newRecord) {
    return ["Recorded with no values to compare."];
  }

  const lines: string[] = [];
  const keys = new Set([
    ...Object.keys(oldRecord ?? {}),
    ...Object.keys(newRecord ?? {}),
  ]);

  for (const key of keys) {
    if (key === "correction") continue;
    // Raw record ids mean nothing to the owner; the entity column
    // already names the record in words where it can be resolved.
    if (["productId", "orderId", "parentId", "versionId"].includes(key)) {
      continue;
    }
    const before = oldRecord?.[key];
    const after = newRecord?.[key];
    if (key === "permissions") {
      lines.push(...permissionLines(before, after, oldRecord !== null));
      continue;
    }
    const beforeText = formatAuditValue(key, before);
    const afterText = formatAuditValue(key, after);
    if (oldRecord && newRecord) {
      if (beforeText === afterText) continue;
      lines.push(`${fieldLabel(key)}: ${beforeText} → ${afterText}`);
    } else if (newRecord) {
      if (after === null || after === undefined || after === "") continue;
      lines.push(`${fieldLabel(key)}: ${afterText}`);
    } else if (oldRecord) {
      if (before === null || before === undefined || before === "") continue;
      lines.push(`${fieldLabel(key)}: ${beforeText}`);
    }
  }

  if (newRecord?.correction === true) {
    lines.push("Correction of a mistake. No email was sent.");
  }
  if (entry.action === "order.illegal_transition") {
    const from = formatAuditValue("from", oldRecord?.from);
    const to = formatAuditValue("to", newRecord?.to);
    return [
      `Tried to move from ${from} to ${to}.`,
      "The change was refused and the order was left as it was.",
    ];
  }
  if (lines.length === 0) {
    lines.push("Saved with no visible value change.");
  }
  return lines.slice(0, 8);
}
