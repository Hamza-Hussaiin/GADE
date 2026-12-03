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

/**
 * The colours a product is shown in (owner request, 2026-12-03): the
 * admin's declared list first, in their order, then any variant
 * colours that are not on the list, so a sellable colour never hides
 * just because it was not typed into the Colours section.
 */
export function effectiveColours(product: {
  colours: string[];
  variants: CatalogVariant[];
}): string[] {
  const result: string[] = [];
  for (const colour of product.colours) {
    if (colour && !result.includes(colour)) result.push(colour);
  }
  for (const colour of productColours(product.variants)) {
    if (!result.includes(colour)) result.push(colour);
  }
  return result;
}

/**
 * The full picture list for one colour, for the product page gallery:
 * the colour's own pictures first (in their saved order), then the
 * shared untagged pictures. When the colour has neither, every
 * picture applies, so products listed before colour groups existed
 * keep showing their whole gallery. A null colour means no colour
 * chosen: shared pictures first, then everything.
 */
export function galleryForColour(
  images: CatalogImage[],
  colour: string | null,
): CatalogImage[] {
  const sorted = [...images].sort((a, b) => a.sortOrder - b.sortOrder);
  if (colour) {
    const tagged = sorted.filter((image) => image.colour === colour);
    const untagged = sorted.filter((image) => image.colour === null);
    const pool = [...tagged, ...untagged];
    return pool.length > 0 ? pool : sorted;
  }
  const generic = sorted.filter((image) => image.colour === null);
  return generic.length > 0 ? generic : sorted;
}

export interface ColourPictures {
  front: CatalogImage | null;
  back: CatalogImage | null;
}

/**
 * Pictures for a colour: the ones tagged with it come first (first is
 * the front, second the back), then the untagged pictures, which the
 * admin UI promises "show for every colour" — so a colour with only a
 * tagged front still gets the untagged picture 2 as its back. When a
 * colour has no tagged and no untagged pictures, all pictures apply,
 * so older products keep the classic front/back hover behaviour.
 */
export function picturesForColour(
  images: CatalogImage[],
  colour: string | null,
): ColourPictures {
  const sorted = [...images].sort((a, b) => a.sortOrder - b.sortOrder);
  if (colour) {
    const tagged = sorted.filter((image) => image.colour === colour);
    const untagged = sorted.filter((image) => image.colour === null);
    const pool = [...tagged, ...untagged];
    const effective = pool.length > 0 ? pool : sorted;
    return { front: effective[0] ?? null, back: effective[1] ?? null };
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
