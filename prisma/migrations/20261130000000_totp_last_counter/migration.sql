-- Audit fix MIN-04 — remember the last accepted TOTP counter per user so
-- a captured code cannot be replayed inside its validity window.
ALTER TABLE "users" ADD COLUMN "totp_last_counter" INTEGER;
