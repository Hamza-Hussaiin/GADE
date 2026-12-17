-- Two order identifiers (owner request, 2026-12-18).
--
-- Existing orders keep their customer-facing GADE-000009 style ID:
-- public_id stays NULL for them and the app derives that ID from the
-- existing sequential number column. New orders store a random
-- GADE-XXXXXX public ID in public_id.
--
-- The existing number column becomes the Internal Order Number. A
-- singleton counter, initialised from the highest existing number,
-- is locked and incremented inside each new order transaction so
-- concurrent orders get unique sequential internal numbers without
-- gaps from rolled back transactions.

ALTER TABLE "orders" ADD COLUMN "public_id" TEXT;

CREATE UNIQUE INDEX "orders_public_id_key" ON "orders"("public_id");

CREATE TABLE "order_number_counter" (
    "id" INTEGER NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "order_number_counter_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_number_counter_singleton" CHECK ("id" = 1)
);

INSERT INTO "order_number_counter" ("id", "value")
SELECT 1, COALESCE(MAX("number"), 0) FROM "orders";

SELECT setval(
    pg_get_serial_sequence('orders', 'number'),
    GREATEST(COALESCE((SELECT MAX("number") FROM "orders"), 1), 1),
    EXISTS (SELECT 1 FROM "orders")
);
