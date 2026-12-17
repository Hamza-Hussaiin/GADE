import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Mailer, OrderEmailData } from "@/server/mailer";

/**
 * Email copy rules (owner, 2026-12-08): the customer hears about
 * EVERY order status change, the team hears about new orders,
 * cancellations, return requests and refunds, and NO email prose
 * contains a dash of any kind, because dashes read as machine
 * generated. Only identifiers keep their characters: the order
 * number, URLs and email addresses. This suite renders every
 * template through the Resend mailer with a stubbed fetch, pins the
 * subjects, and asserts the prose is dash free once URLs and the
 * order number are stripped.
 */

interface SentMail {
  to: string;
  subject: string;
  text: string;
}

const sent: SentMail[] = [];
let mailer: Mailer;

const ORDER: OrderEmailData = {
  publicId: "GADE-7K4P9X",
  totalFormatted: "Rs 1,000",
  itemSummary: "1 × Essential Crew Neck Tee (Black / M)",
  courier: "TCS",
  tracking: "TCS123456789",
  customerName: "Test Customer",
};

beforeAll(async () => {
  vi.stubEnv("RESEND_API_KEY", "test-key-not-a-real-secret");
  vi.stubEnv("EMAIL_FROM", "GADE <orders@gadepk.com>");
  vi.stubEnv("APP_URL", "https://www.gadepk.com");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      const payload = JSON.parse(init.body) as SentMail;
      sent.push(payload);
      return { ok: true, text: async () => "" };
    }),
  );
  vi.resetModules();
  const mod = await import("@/server/mailer");
  mailer = mod.mailer;
});

function proseOf(mail: SentMail): string {
  return `${mail.subject}\n${mail.text}`
    .replace(/https?:\/\/\S+/g, "")
    .replaceAll(ORDER.publicId, "");
}

describe("mailer copy", () => {
  it("renders every template with the expected subject", async () => {
    const to = "customer@gade.test";
    await mailer.sendEmailVerification(to, "sampletoken123");
    await mailer.sendPasswordReset(to, "sampletoken123");
    await mailer.sendAccountExistsNotice(to);
    await mailer.sendOrderReceived(to, ORDER);
    await mailer.sendOrderConfirmed(to, ORDER);
    await mailer.sendOrderPacked(to, ORDER);
    await mailer.sendOrderShipped(to, ORDER);
    await mailer.sendOrderDelivered(to, ORDER);
    await mailer.sendOrderCanceled(to, ORDER);
    await mailer.sendOrderReturnRequested(to, ORDER);
    await mailer.sendOrderRefunded(to, ORDER);
    await mailer.sendOrderReturnDeclined(to, ORDER);
    await mailer.sendAdminNewOrder(to, ORDER);
    await mailer.sendAdminOrderCanceled(to, {
      ...ORDER,
      canceledBy: "customer",
    });
    await mailer.sendAdminOrderCanceled(to, { ...ORDER, canceledBy: "team" });
    await mailer.sendAdminReturnRequested(to, ORDER);
    await mailer.sendAdminRefundIssued(to, ORDER);

    expect(sent.map((mail) => mail.subject)).toEqual([
      "Verify your GADE email",
      "Reset your GADE password",
      "You already have a GADE account",
      "Your GADE order GADE-7K4P9X has been received",
      "Your GADE order GADE-7K4P9X is confirmed",
      "Your GADE order GADE-7K4P9X is packed",
      "Your GADE order GADE-7K4P9X has shipped",
      "Your GADE order GADE-7K4P9X was delivered",
      "Your GADE order GADE-7K4P9X has been canceled",
      "We received your return request for order GADE-7K4P9X",
      "Your refund for order GADE-7K4P9X is complete",
      "Your return request for order GADE-7K4P9X was not accepted",
      "New GADE order GADE-7K4P9X",
      "Order GADE-7K4P9X canceled by the customer",
      "Order GADE-7K4P9X canceled by the store team",
      "Return requested for order GADE-7K4P9X",
      "Refund issued for order GADE-7K4P9X",
    ]);
    // Every customer and team order template carries the same
    // Public Order ID in both its subject and its body, and never
    // an internal sequential number.
    expect(
      sent
        .slice(3)
        .every(
          (mail) =>
            mail.subject.includes(ORDER.publicId) &&
            mail.text.includes(ORDER.publicId) &&
            !mail.subject.includes("000010") &&
            !mail.text.includes("000010"),
        ),
    ).toBe(true);
  });

  it("keeps every subject and body free of dashes", () => {
    expect(sent.length).toBe(17);
    for (const mail of sent) {
      const prose = proseOf(mail);
      expect(prose, mail.subject).not.toContain("-");
      expect(prose, mail.subject).not.toContain("–");
      expect(prose, mail.subject).not.toContain("—");
    }
  });

  it("says truthfully who canceled in the team notice", () => {
    const byCustomer = sent.find(
      (mail) => mail.subject === "Order GADE-7K4P9X canceled by the customer",
    );
    const byTeam = sent.find(
      (mail) => mail.subject === "Order GADE-7K4P9X canceled by the store team",
    );
    expect(byCustomer?.text).toContain("The customer canceled order");
    expect(byTeam?.text).toContain("A member of the store team canceled order");
  });
});
