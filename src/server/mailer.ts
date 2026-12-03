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
 * The raw token is a credential: it appears ONLY inside the email
 * itself, never in logs.
 */

/** The order facts a lifecycle email needs (audit MAJ-19, FR-NTF-1). */
export interface OrderEmailData {
  /** Formatted order number, e.g. GADE-000123. */
  number: string;
  /** Formatted total, e.g. "Rs 4,750". */
  totalFormatted: string;
  /** One line per item: "2 × Essential Crew Neck Tee (Black / M)". */
  itemSummary: string;
  courier?: string | null;
  tracking?: string | null;
  /** The ordering customer's name (admin notifications). */
  customerName?: string | null;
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
  /** Order lifecycle emails (FR-NTF-1, audit MAJ-19). */
  sendOrderConfirmation(to: string, order: OrderEmailData): Promise<void>;
  sendOrderShipped(to: string, order: OrderEmailData): Promise<void>;
  sendOrderDelivered(to: string, order: OrderEmailData): Promise<void>;
  /**
   * Admin notifications (owner request, 2026-12-03): the store is
   * told about the order events it did not start itself — a new
   * order, a customer cancellation, a return request.
   */
  sendAdminNewOrder(to: string, order: OrderEmailData): Promise<void>;
  sendAdminOrderCanceled(to: string, order: OrderEmailData): Promise<void>;
  sendAdminReturnRequested(to: string, order: OrderEmailData): Promise<void>;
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

  async sendOrderConfirmation(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.number} is confirmed`, [
      `Thank you for shopping with GADE. Your order ${order.number} is confirmed.`,
      "",
      order.itemSummary,
      "",
      `Total: ${order.totalFormatted} (Cash on Delivery)`,
      "",
      "We will email you again when your order ships.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendOrderShipped(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Your GADE order ${order.number} has shipped`, [
      `Good news: your order ${order.number} is on its way.`,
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
    await sendViaResend(to, `Your GADE order ${order.number} was delivered`, [
      `Your order ${order.number} has been delivered. We hope you love it.`,
      "",
      order.itemSummary,
      "",
      "Not quite right? You can request a return from your account",
      "within the return window shown on the order page.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAdminNewOrder(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `New GADE order ${order.number}`, [
      `A new order was placed on GADE: ${order.number}.`,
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
    await sendViaResend(to, `Order ${order.number} canceled by the customer`, [
      `The customer canceled order ${order.number}.`,
      "",
      order.itemSummary,
      "",
      `Total was: ${order.totalFormatted}`,
      order.customerName ? `Customer: ${order.customerName}` : "",
      "",
      "The reserved stock has been released. No action is needed.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAccountExistsNotice(to: string): Promise<void> {
    await sendViaResend(to, "You already have a GADE account", [
      "Someone (probably you) tried to create a new GADE account with this email address.",
      "",
      "You already have an account, so no new account was made. Just log in:",
      `${appUrl()}/login`,
      "",
      "If you forgot your password, you can reset it from the login page.",
      "If this was not you, you can ignore this email — nothing has changed.",
      "",
      "GADE · MORE FOR LESS.",
    ].join("\n"));
  }

  async sendAdminReturnRequested(to: string, order: OrderEmailData): Promise<void> {
    await sendViaResend(to, `Return requested for order ${order.number}`, [
      `A return was requested for order ${order.number}.`,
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

  async sendOrderConfirmation(to: string): Promise<void> {
    this.log("order-confirmation", to);
  }

  async sendOrderShipped(to: string): Promise<void> {
    this.log("order-shipped", to);
  }

  async sendOrderDelivered(to: string): Promise<void> {
    this.log("order-delivered", to);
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
}

export const mailer: Mailer = process.env.RESEND_API_KEY
  ? new ResendMailer()
  : new LogMailer();
