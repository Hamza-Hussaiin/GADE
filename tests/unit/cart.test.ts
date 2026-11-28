import { describe, expect, it } from "vitest";
import {
  addItem,
  cartCount,
  mergeCarts,
  removeItem,
  sanitizeCart,
  setQty,
  type Cart,
} from "@/lib/cart";

/**
 * Guest cart pure logic (M3, TRACK.md visitor flow step 5): adding
 * merges duplicates, quantities cap at known stock, and the login
 * merge combines carts the same way.
 */
describe("addItem", () => {
  it("adds a new line", () => {
    expect(addItem([], "v1", 2)).toEqual([{ variantId: "v1", qty: 2 }]);
  });

  it("merges duplicates into one line", () => {
    const cart: Cart = [{ variantId: "v1", qty: 1 }];
    expect(addItem(cart, "v1", 2)).toEqual([{ variantId: "v1", qty: 3 }]);
    expect(addItem(cart, "v2", 1)).toEqual([
      { variantId: "v1", qty: 1 },
      { variantId: "v2", qty: 1 },
    ]);
  });

  it("caps the merged quantity at known stock", () => {
    const cart: Cart = [{ variantId: "v1", qty: 4 }];
    expect(addItem(cart, "v1", 3, 5)).toEqual([{ variantId: "v1", qty: 5 }]);
  });

  it("does not add when stock is zero", () => {
    expect(addItem([], "v1", 2, 0)).toEqual([]);
  });

  it("does not mutate the input cart", () => {
    const cart: Cart = [{ variantId: "v1", qty: 1 }];
    addItem(cart, "v1", 1);
    expect(cart).toEqual([{ variantId: "v1", qty: 1 }]);
  });
});

describe("setQty and removeItem", () => {
  const cart: Cart = [
    { variantId: "v1", qty: 2 },
    { variantId: "v2", qty: 1 },
  ];

  it("sets a quantity, capped by stock when known", () => {
    expect(setQty(cart, "v1", 5)).toEqual([
      { variantId: "v1", qty: 5 },
      { variantId: "v2", qty: 1 },
    ]);
    expect(setQty(cart, "v1", 10, 3)).toEqual([
      { variantId: "v1", qty: 3 },
      { variantId: "v2", qty: 1 },
    ]);
  });

  it("removes the line at zero", () => {
    expect(setQty(cart, "v1", 0)).toEqual([{ variantId: "v2", qty: 1 }]);
  });

  it("removes a line entirely", () => {
    expect(removeItem(cart, "v2")).toEqual([{ variantId: "v1", qty: 2 }]);
    expect(removeItem(cart, "missing")).toEqual(cart);
  });
});

describe("cartCount", () => {
  it("sums quantities", () => {
    expect(cartCount([])).toBe(0);
    expect(
      cartCount([
        { variantId: "v1", qty: 2 },
        { variantId: "v2", qty: 3 },
      ]),
    ).toBe(5);
  });
});

describe("mergeCarts", () => {
  it("combines duplicates across carts", () => {
    const account: Cart = [{ variantId: "v1", qty: 1 }];
    const guest: Cart = [
      { variantId: "v1", qty: 2 },
      { variantId: "v2", qty: 1 },
    ];
    expect(mergeCarts(account, guest)).toEqual([
      { variantId: "v1", qty: 3 },
      { variantId: "v2", qty: 1 },
    ]);
  });

  it("caps merged quantities by known stock", () => {
    const account: Cart = [{ variantId: "v1", qty: 4 }];
    const guest: Cart = [{ variantId: "v1", qty: 4 }];
    const stock = new Map([["v1", 6]]);
    expect(mergeCarts(account, guest, stock)).toEqual([
      { variantId: "v1", qty: 6 },
    ]);
  });
});

describe("sanitizeCart", () => {
  it("cleans untrusted localStorage data", () => {
    expect(sanitizeCart(null)).toEqual([]);
    expect(sanitizeCart("nope")).toEqual([]);
    expect(
      sanitizeCart([
        { variantId: "v1", qty: 2 },
        { variantId: "v1", qty: 1 },
        { variantId: "", qty: 3 },
        { variantId: "v2", qty: 0 },
        { variantId: "v3", qty: 1.9 },
        { bogus: true },
      ]),
    ).toEqual([
      { variantId: "v1", qty: 3 },
      { variantId: "v3", qty: 1 },
    ]);
  });
});
