-- Product colours list (owner request, 2026-12-03): the colours of a
-- product become a declared list on the product itself, instead of
-- being inferred from variant rows and picture tags. Backfilled from
-- exactly those two sources, so every existing product keeps the
-- colours it already shows in the shop.
ALTER TABLE "products" ADD COLUMN "colours" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "products" AS p
SET "colours" = COALESCE(
  (
    SELECT array_agg(c ORDER BY c)
    FROM (
      SELECT DISTINCT v."colour" AS c
      FROM "product_variants" AS v
      WHERE v."product_id" = p."id" AND v."colour" IS NOT NULL AND v."colour" <> ''
      UNION
      SELECT DISTINCT i."colour" AS c
      FROM "product_images" AS i
      WHERE i."product_id" = p."id" AND i."colour" IS NOT NULL AND i."colour" <> ''
    ) AS found
  ),
  ARRAY[]::TEXT[]
);
