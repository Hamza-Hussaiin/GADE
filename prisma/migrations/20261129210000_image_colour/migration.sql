-- Quick add slice — per-colour product pictures: the shop card swaps
-- the photo when the shopper picks a colour swatch.
ALTER TABLE "product_images" ADD COLUMN "colour" TEXT;
