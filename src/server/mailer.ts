import nodemailer, { type Transporter } from "nodemailer";

/**
 * Mailer (M1 interface, real SMTP from 2026-11-29).
 *
 * Transactional email goes through this interface. When SMTP settings
 * are present in the environment (SMTP_HOST, SMTP_USER, SMTP_PASS),
 * mail is really sent through that server — for GADE that is Gmail
 * SMTP with an app password for gade.official01@gmail.com. Without
 * SMTP settings the mailer falls back to logging in development, so
 * local work never breaks; links are built from APP_URL (default
 * http://localhost:3000).
 *
 * The raw token is a credential: it appears ONLY inside the email
 * itself, never in logs.
 */

export interface Mailer {
  /** Send the email verification link containing the raw token. */
  sendEmailVerification(to: string, rawToken: string): Promise<void>;
  /** Send the password reset link containing the raw token. */
  sendPasswordReset(to: string, rawToken: string): Promise<void>;
}

function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

function smtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
  );
}

let transporter: Transporter | undefined;

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? "587"),
      secure: Number(process.env.SMTP_PORT ?? "587") === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

class SmtpMailer implements Mailer {
  private async send(to: string, subject: string, text: string): Promise<void> {
    const from = process.env.EMAIL_FROM ?? process.env.SMTP_USER;
    await getTransporter().sendMail({ from, to, subject, text });
  }

  async sendEmailVerification(to: string, rawToken: string): Promise<void> {
    const link = `${appUrl()}/verify-email/${rawToken}`;
    await this.send(
      to,
      "Verify your GADE email",
      [
        "Welcome to GADE.",
        "",
        "Please verify your email address by opening this link:",
        link,
        "",
        "The link works once and expires in 24 hours. If you did not",
        "create a GADE account, you can ignore this email.",
        "",
        "GADE · MORE FOR LESS.",
      ].join("\n"),
    );
  }

  async sendPasswordReset(to: string, rawToken: string): Promise<void> {
    const link = `${appUrl()}/reset-password/${rawToken}`;
    await this.send(
      to,
      "Reset your GADE password",
      [
        "We received a request to reset your GADE password.",
        "",
        "Open this link to choose a new password:",
        link,
        "",
        "The link works once and expires in 1 hour. If you did not ask",
        "for a reset, ignore this email and your password stays the same.",
        "",
        "GADE · MORE FOR LESS.",
      ].join("\n"),
    );
  }
}

class LogMailer implements Mailer {
  private log(kind: string, to: string): void {
    if (process.env.NODE_ENV !== "production") {
      // The raw token is deliberately NOT logged — it is a credential.
      console.info(
        `[mailer:log] ${kind} email queued for ${to} (SMTP not configured, nothing was sent)`,
      );
    }
  }

  async sendEmailVerification(to: string): Promise<void> {
    this.log("verification", to);
  }

  async sendPasswordReset(to: string): Promise<void> {
    this.log("password-reset", to);
  }
}

export const mailer: Mailer = smtpConfigured()
  ? new SmtpMailer()
  : new LogMailer();
