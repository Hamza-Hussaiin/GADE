/**
 * Mailer (M1 stub).
 *
 * No email provider has been chosen yet (open client input — see
 * TRACK.md), so transactional email goes through this interface and the
 * current implementation only logs in development and otherwise no-ops.
 * When a provider is picked, implement `Mailer` against it in this file;
 * nothing else changes — the auth service already calls
 * `mailer.sendEmailVerification(...)` / `mailer.sendPasswordReset(...)`
 * with the raw, single-use token.
 */

export interface Mailer {
  /** Send the email-verification link containing the raw token. */
  sendEmailVerification(to: string, rawToken: string): Promise<void>;
  /** Send the password-reset link containing the raw token. */
  sendPasswordReset(to: string, rawToken: string): Promise<void>;
}

class LogMailer implements Mailer {
  private log(kind: string, to: string): void {
    if (process.env.NODE_ENV !== "production") {
      // The raw token is deliberately NOT logged — it is a credential.
      console.info(`[mailer:stub] ${kind} email queued for ${to} (no provider configured)`);
    }
  }

  async sendEmailVerification(to: string): Promise<void> {
    this.log("verification", to);
  }

  async sendPasswordReset(to: string): Promise<void> {
    this.log("password-reset", to);
  }
}

export const mailer: Mailer = new LogMailer();
