-- Product discount percentage (owner request, 2026-12-18): each
-- product can carry a whole percentage discount (0 to 90). Customers
-- pay the variant price reduced by this percentage, rounded to the
-- nearest whole rupee; 0 means no discount and every existing
-- product keeps its current price. The check constraint mirrors the
-- admin form validation so no path can store an out of range value.
ALTER TABLE "products" ADD COLUMN "discount_percent" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "products"
  ADD CONSTRAINT "products_discount_percent_range"
  CHECK ("discount_percent" >= 0 AND "discount_percent" <= 90);
