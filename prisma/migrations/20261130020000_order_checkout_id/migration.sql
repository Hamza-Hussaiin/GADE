-- Audit fix MAJ-02 — idempotent checkout: every order records the
-- checkout that created it, uniquely, so a retried or replayed submit
-- returns the existing order instead of placing a duplicate.
ALTER TABLE "orders" ADD COLUMN "checkout_id" TEXT;
CREATE UNIQUE INDEX "orders_checkout_id_key" ON "orders"("checkout_id");
