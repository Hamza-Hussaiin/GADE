/**
 * Mailer (M1 interface, Resend from 2026-11-29).
 *
 * Transactional email goes through this interface and is sent by
 * Resend (https://resend.com), a proper email service — the owner's
 * call over Gmail SMTP app passwords, which tied every customer
 * email to the admin's personal mailbox. When RESEND_API_KEY is set,
 * mail really sends from EMAIL_FROM; without a key the mailer falls
 * back to logging in development, so local work never breaks. Links
 * are built from APP_URL (default http://localhost:3000).
 *
 * Note: until a sending domain is verified in Resend, Resend only
 * delivers to the account owner's own email (test mode). Verify the
 * store domain in the Resend dashboard to email all customers.
 *
 * Copy rule (owner, 2026-12-08): email prose carries NO dashes of
 * any kind, because they read as machine generated. Subjects and
 * body lines are written without hyphens or dash punctuation; only
 * identifiers keep their characters (the order number, URLs, email
 * addresses). A unit test renders every template and enforces this.
 *
 * The raw token is a credential: it appears ONLY inside the email
 * itself, never in logs.
 */

/** The order facts a lifecycle email needs (audit MAJ-19, FR-NTF-1). */
export interface OrderEmailData {
  /** Public Order ID, e.g. GADE-7K4P9X for new orders. */
  publicId: string;
  /** Formatted total, e.g. "Rs 4,750". */
  totalFormatted: string;
  /** One line per item: "2 × Essential Crew Neck Tee (Black / M)". */
  itemSummary: string;
  courier?: string | null;
  tracking?: string | null;
  /** The ordering customer's name (admin notifications). */
  customerName?: string | null;
  /** Who canceled the order (admin cancellation notice only). */
  canceledBy?: "customer" | "team";
}

export interface Mailer {
  /** Send the email verification link containing the raw token. */
  sendEmailVerification(to: string, rawToken: string): Promise<void>;
  /** Send the password reset link containing the raw token. */
  sendPasswordReset(to: string, rawToken: string): Promise<void>;
  /**
   * Tell an existing account holder that someone tried to sign up
   * with their email (penetration test 2026-12-03): signup answers
   * identically whether the email is new or taken, so the only
   * person who learns the account exists is its owner.
   */
  sendAccountExistsNotice(to: string): Promise<void>;
  /**
   * Order lifecycle emails to the customer (FR-NTF-1, audit MAJ-19;
   * extended 2026-12-08 so EVERY status change emails the customer:
   * received at placement, then confirmed, packed, shipped,
   * delivered, canceled, return requested, refunded, and a dedicated
   * notice when a return request is declined).
   */
  sendOrderReceived(to: string, order: OrderEmailData): Promise<void>;
  sendOrderConfirmed(to: string, order: OrderEmailData): Promise<void>;
  sendOrderPacked(to: string, order: OrderEmailData): Promise<void>;
  sendOrderShipped(to: string, order: OrderEmailData): Promise<void>;
  sendOrderDelivered(to: string, order: OrderEmailData): Promise<void>;
  sendOrderCanceled(to: string, order: OrderEmailData): Promise<void>;
  sendOrderReturnRequested(to: string, order: OrderEmailData): Promise<void>;
  sendOrderRefunded(to: string, order: OrderEmailData): Promise<void>;
  sendOrderReturnDeclined(to: string, order: OrderEmailData): Promise<void>;
  /**
   * Team notifications (owner request, 2026-12-03; extended
   * 2026-12-08): the store team hears about a new order, a
   * cancellation (by the customer or by the team), a return request
   * and a refund being issued. Recipients are resolved in the
   * orders service: brand contact, Super Admins and related staff.
   */
  sendAdminNewOrder(to: string, order: OrderEmailData): Promise<void>;
  sendAdminOrderCanceled(to: string, order: OrderEmailData): Promise<void>;
  sendAdminReturnRequested(to: string, order: OrderEmailData): Promise<void>;
  sendAdminRefundIssued(to: string, order: OrderEmailData): Promise<void>;
}

function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

async function sendViaResend(
  to: string,
  subject: string,
  text: string,
): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "GADE <onboarding@resend.dev>",
      to,
      subject,
      text,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Resend send failed (${response.status}): ${detail}`);
  }
}

class ResendMailer implements Mailer {
  async sendEmailVerification(to: string, rawToken: string): Promise<void> {
    const link = `${appUrl()}/verify-email/${rawToken}`;
    await sendViaResend(to, "Verify your GADE email", [
      "Welcome to GADE.",
      "",
      "Please verify your email address by opening this link:",
      link,
      "",
      "The link works once and expires in 24 hours. If you did not",
      "create a GADE account, you can ignore this email.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendPasswordReset(to: string, rawToken: string): Promise<void> {
    const link = `${appUrl()}/reset-password/${rawToken}`;
    await sendViaResend(to, "Reset your GADE password", [
      "We received a request to reset your GADE password.",
      "",
      "Open this link to choose a new password:",
      link,
      "",
      "The link works once and expires in 1 hour. If you did not ask",
      "for a reset, ignore this email and your password stays the same.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderReceived(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.publicId} has been received`, [
      `Thank you for shopping with GADE. We have received your order ${order.publicId}.`,
      "",
      order.itemSummary,
      "",
      `Total: ${order.totalFormatted} (Cash on Delivery)`,
      "",
      "We will email you when your order is confirmed and again when it ships.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderConfirmed(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.publicId} is confirmed`, [
      `Good news: your order ${order.publicId} is confirmed and we are preparing it now.`,
      "",
      order.itemSummary,
      "",
      `Total: ${order.totalFormatted} (Cash on Delivery)`,
      "",
      "We will email you again when your order is packed.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderPacked(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.publicId} is packed`, [
      `Your order ${order.publicId} is packed and getting ready to ship.`,
      "",
      order.itemSummary,
      "",
      "We will email you the courier and tracking details as soon as it leaves us.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderShipped(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.publicId} has shipped`, [
      `Good news: your order ${order.publicId} is on its way.`,
      "",
      order.itemSummary,
      "",
      `Courier: ${order.courier ?? "Our courier partner"}`,
      `Tracking: ${order.tracking ?? "To follow"}`,
      "",
      `Please keep ${order.totalFormatted} ready for Cash on Delivery.`,
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderDelivered(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.publicId} was delivered`, [
      `Your order ${order.publicId} has been delivered. We hope you love it.`,
      "",
      order.itemSummary,
      "",
      "Not quite right? You can request a return from your account",
      "within the return window shown on the order page.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderCanceled(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.publicId} has been canceled`, [
      `Your order ${order.publicId} has been canceled.`,
      "",
      order.itemSummary,
      "",
      `Total was: ${order.totalFormatted}`,
      "",
      "This order was Cash on Delivery, so no payment was taken and nothing is owed.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderReturnRequested(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `We received your return request for order ${order.publicId}`, [
      `We have received your return request for order ${order.publicId}.`,
      "",
      order.itemSummary,
      "",
      "Our team will review it and email you the decision. If the return",
      "is accepted, we will complete your refund and let you know.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderRefunded(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your refund for order ${order.publicId} is complete`, [
      `Your refund for order ${order.publicId} is complete.`,
      "",
      order.itemSummary,
      "",
      "Our team has processed the refund for the returned items.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderReturnDeclined(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your return request for order ${order.publicId} was not accepted`, [
      `We reviewed your return request for order ${order.publicId} and we could not accept it.`,
      "",
      order.itemSummary,
      "",
      "Your order stays delivered and complete. If you think we missed",
      "something, message us on WhatsApp from the store site and we",
      "will look again.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAdminNewOrder(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `New GADE order ${order.publicId}`, [
      `A new order was placed on GADE: ${order.publicId}.`,
      "",
      order.itemSummary,
      "",
      `Total: ${order.totalFormatted} (Cash on Delivery)`,
      order.customerName ? `Customer: ${order.customerName}` : "",
      "",
      `Open the admin to process it: ${appUrl()}/admin/orders`,
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAdminOrderCanceled(to: string, order: OrderEmailData): Promise<void> {
    const byTeam = order.canceledBy === "team";
    await sendViaResend(
      to,
      byTeam
        ? `Order ${order.publicId} canceled by the store team`
        : `Order ${order.publicId} canceled by the customer`,
      [
        byTeam
          ? `A member of the store team canceled order ${order.publicId}.`
          : `The customer canceled order ${order.publicId}.`,
        "",
        order.itemSummary,
        "",
        `Total was: ${order.totalFormatted}`,
        order.customerName ? `Customer: ${order.customerName}` : "",
        "",
        "The reserved stock has been released. No action is needed.",
        "",
        "GADE · MORE FOR LESS.",
      ].join("\n"),
    );
  }

  async sendAccountExistsNotice(to: string): Promise<void> {
    await sendViaResend(to, "You already have a GADE account", [
      "Someone (probably you) tried to create a new GADE account with this email address.",
      "",
      "You already have an account, so no new account was made. Just log in:",
      `${appUrl()}/login`,
      "",
      "If you forgot your password, you can reset it from the login page.",
      "If this was not you, you can ignore this email. Nothing has changed.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAdminReturnRequested(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Return requested for order ${order.publicId}`, [
      `A return was requested for order ${order.publicId}.`,
      "",
      order.itemSummary,
      "",
      `Total: ${order.totalFormatted}`,
      order.customerName ? `Customer: ${order.customerName}` : "",
      "",
      `Review it in the admin: ${appUrl()}/admin/orders`,
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAdminRefundIssued(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Refund issued for order ${order.publicId}`, [
      `A refund was issued for order ${order.publicId}.`,
      "",
      order.itemSummary,
      "",
      `Total: ${order.totalFormatted}`,
      order.customerName ? `Customer: ${order.customerName}` : "",
      "",
      "The returned items have been restocked.",
      "",
      `See it in the admin: ${appUrl()}/admin/orders`,
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }
}

class LogMailer implements Mailer {
  private log(kind: string, to: string): void {
    if (process.env.NODE_ENV !== "production") {
      // The raw token is deliberately NOT logged — it is a credential.
      console.info(
        `[mailer:log] ${kind} email queued for ${to} (RESEND_API_KEY not configured, nothing was sent)`,
      );
    }
  }

  async sendEmailVerification(to: string): Promise<void> {
    this.log("verification", to);
  }

  async sendPasswordReset(to: string): Promise<void> {
    this.log("password-reset", to);
  }

  async sendAccountExistsNotice(to: string): Promise<void> {
    this.log("account-exists", to);
  }

  async sendOrderReceived(to: string): Promise<void> {
    this.log("order-received", to);
  }

  async sendOrderConfirmed(to: string): Promise<void> {
    this.log("order-confirmed", to);
  }

  async sendOrderPacked(to: string): Promise<void> {
    this.log("order-packed", to);
  }

  async sendOrderShipped(to: string): Promise<void> {
    this.log("order-shipped", to);
  }

  async sendOrderDelivered(to: string): Promise<void> {
    this.log("order-delivered", to);
  }

  async sendOrderCanceled(to: string): Promise<void> {
    this.log("order-canceled", to);
  }

  async sendOrderReturnRequested(to: string): Promise<void> {
    this.log("order-return-requested", to);
  }

  async sendOrderRefunded(to: string): Promise<void> {
    this.log("order-refunded", to);
  }

  async sendOrderReturnDeclined(to: string): Promise<void> {
    this.log("order-return-declined", to);
  }

  async sendAdminNewOrder(to: string): Promise<void> {
    this.log("admin-new-order", to);
  }

  async sendAdminOrderCanceled(to: string): Promise<void> {
    this.log("admin-order-canceled", to);
  }

  async sendAdminReturnRequested(to: string): Promise<void> {
    this.log("admin-return-requested", to);
  }

  async sendAdminRefundIssued(to: string): Promise<void> {
    this.log("admin-refund-issued", to);
  }
}

export const mailer: Mailer = process.env.RESEND_API_KEY
  ? new ResendMailer()
  : new LogMailer();
