import type { CatalogImage, CatalogVariant } from "@/server/services/catalog-types";

/**
 * Shop card colour logic (quick add slice, owner request 2026-11-29).
 * Pure helpers shared by the product card: which colours a product
 * comes in, which pictures belong to a colour, and which sizes of a
 * colour can be quick added. Unit tested in tests/unit/card-colours.
 */

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const;

function sizeRank(size: string | null): number {
  if (size === null) return -1;
  const index = (SIZE_ORDER as readonly string[]).indexOf(size.toUpperCase());
  return index === -1 ? SIZE_ORDER.length : index;
}

/** Distinct variant colours, in the order the variants define them. */
export function productColours(variants: CatalogVariant[]): string[] {
  const seen: string[] = [];
  for (const variant of variants) {
    if (variant.colour && !seen.includes(variant.colour)) {
      seen.push(variant.colour);
    }
  }
  return seen;
}

export interface ColourPictures {
  front: CatalogImage | null;
  back: CatalogImage | null;
}

/**
 * Pictures for a colour: the ones tagged with it (first is the front,
 * second the back). When the colour has no tagged pictures, the
 * product's generic pictures apply (untagged ones first, then any),
 * so older products keep the classic front/back hover behaviour.
 */
export function picturesForColour(
  images: CatalogImage[],
  colour: string | null,
): ColourPictures {
  const sorted = [...images].sort((a, b) => a.sortOrder - b.sortOrder);
  if (colour) {
    const tagged = sorted.filter((image) => image.colour === colour);
    if (tagged.length > 0) {
      return { front: tagged[0], back: tagged[1] ?? null };
    }
  }
  const generic = sorted.filter((image) => image.colour === null);
  const pool = generic.length > 0 ? generic : sorted;
  return { front: pool[0] ?? null, back: pool[1] ?? null };
}

/** Active variants of a colour, sizes in shop order (XS to XXXL). */
export function variantsForColour(
  variants: CatalogVariant[],
  colour: string | null,
): CatalogVariant[] {
  return variants
    .filter((variant) => variant.isActive)
    .filter((variant) => colour === null || variant.colour === colour)
    .sort((a, b) => {
      const rank = sizeRank(a.size) - sizeRank(b.size);
      if (rank !== 0) return rank;
      return (a.size ?? "").localeCompare(b.size ?? "");
    });
}
