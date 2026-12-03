import { describe, expect, it } from "vitest";
import {
  effectiveColours,
  galleryForColour,
  picturesForColour,
  productColours,
  variantsForColour,
} from "@/lib/card-colours";
import type { CatalogImage, CatalogVariant } from "@/server/services/catalog-types";

function variant(
  sku: string,
  size: string | null,
  colour: string | null,
  stock = 5,
): CatalogVariant {
  return {
    id: `v-${sku}`,
    sku,
    size,
    colour,
    pricePaisa: 100_000,
    stock,
    isActive: true,
  };
}

function image(url: string, sortOrder: number, colour: string | null): CatalogImage {
  return { id: `i-${url}`, url, alt: url, sortOrder, colour };
}

const VARIANTS = [
  variant("TEE-BLK-M", "M", "Black"),
  variant("TEE-BLK-S", "S", "Black"),
  variant("TEE-WHT-S", "S", "White"),
  variant("TEE-BLK-L", "L", "Black"),
  variant("TEE-BLK-XS", "XS", "Black"),
];

const IMAGES = [
  image("/black-front.png", 0, "Black"),
  image("/black-back.png", 1, "Black"),
  image("/white-front.png", 2, "White"),
];

describe("productColours", () => {
  it("lists distinct colours in variant order", () => {
    expect(productColours(VARIANTS)).toEqual(["Black", "White"]);
  });

  it("is empty when variants carry no colour", () => {
    expect(productColours([variant("A", "M", null)])).toEqual([]);
  });
});

describe("picturesForColour", () => {
  it("returns the tagged front and back", () => {
    const { front, back } = picturesForColour(IMAGES, "Black");
    expect(front?.url).toBe("/black-front.png");
    expect(back?.url).toBe("/black-back.png");
  });

  it("returns a front only when the colour has one picture", () => {
    const { front, back } = picturesForColour(IMAGES, "White");
    expect(front?.url).toBe("/white-front.png");
    expect(back).toBeNull();
  });

  it("uses the untagged picture 2 as the back when only the front is tagged", () => {
    // The owner's hoodie setup: front tagged with the colour, the back
    // picture left untagged. Untagged pictures show for every colour,
    // so the card must still flip to the back on hover.
    const images = [
      image("/hoodie-front.png", 0, "Black"),
      image("/hoodie-back.png", 1, null),
      image("/hoodie-extra.png", 2, null),
    ];
    const { front, back } = picturesForColour(images, "Black");
    expect(front?.url).toBe("/hoodie-front.png");
    expect(back?.url).toBe("/hoodie-back.png");
  });

  it("never borrows another colour's tagged picture as the back", () => {
    const images = [
      image("/hoodie-front.png", 0, "Black"),
      image("/white-front.png", 1, "White"),
      image("/hoodie-back.png", 2, null),
    ];
    const { front, back } = picturesForColour(images, "Black");
    expect(front?.url).toBe("/hoodie-front.png");
    expect(back?.url).toBe("/hoodie-back.png");
  });

  it("falls back to generic pictures for an untagged colour", () => {
    const images = [image("/any.png", 0, null), image("/any-back.png", 1, null)];
    const { front, back } = picturesForColour(images, "Charcoal");
    expect(front?.url).toBe("/any.png");
    expect(back?.url).toBe("/any-back.png");
  });

  it("uses all pictures when colour is null", () => {
    const { front, back } = picturesForColour(IMAGES, null);
    expect(front?.url).toBe("/black-front.png");
    expect(back?.url).toBe("/black-back.png");
  });
});

describe("variantsForColour", () => {
  it("filters by colour and orders sizes XS to L", () => {
    const sizes = variantsForColour(VARIANTS, "Black").map((v) => v.size);
    expect(sizes).toEqual(["XS", "S", "M", "L"]);
  });

  it("keeps one size (null) variants for bags and accessories", () => {
    const tote = [variant("TOTE-BLK", null, "Black")];
    expect(variantsForColour(tote, "Black")).toHaveLength(1);
  });
});

describe("effectiveColours", () => {
  it("puts the declared list first, in the admin's order", () => {
    const product = { colours: ["White", "Black"], variants: VARIANTS };
    expect(effectiveColours(product)).toEqual(["White", "Black"]);
  });

  it("adds variant colours that are not on the list", () => {
    const product = { colours: ["Black"], variants: VARIANTS };
    expect(effectiveColours(product)).toEqual(["Black", "White"]);
  });

  it("falls back to variant colours when nothing is declared", () => {
    const product = { colours: [], variants: VARIANTS };
    expect(effectiveColours(product)).toEqual(["Black", "White"]);
  });

  it("is empty for a colourless product", () => {
    const product = { colours: [], variants: [variant("A", "M", null)] };
    expect(effectiveColours(product)).toEqual([]);
  });
});

describe("galleryForColour", () => {
  const images = [
    image("/shared.png", 0, null),
    image("/black-front.png", 1, "Black"),
    image("/white-front.png", 2, "White"),
    image("/black-back.png", 3, "Black"),
  ];

  it("returns the colour's pictures first, then the shared ones", () => {
    expect(galleryForColour(images, "Black").map((i) => i.url)).toEqual([
      "/black-front.png",
      "/black-back.png",
      "/shared.png",
    ]);
  });

  it("never borrows another colour's pictures", () => {
    expect(galleryForColour(images, "White").map((i) => i.url)).toEqual([
      "/white-front.png",
      "/shared.png",
    ]);
  });

  it("falls back to all pictures for a colour with none of its own", () => {
    const only = [image("/a.png", 0, "Black"), image("/b.png", 1, "Black")];
    expect(galleryForColour(only, "White").map((i) => i.url)).toEqual([
      "/a.png",
      "/b.png",
    ]);
  });

  it("with no colour chosen, shared pictures lead", () => {
    expect(galleryForColour(images, null).map((i) => i.url)).toEqual([
      "/shared.png",
    ]);
  });
});
