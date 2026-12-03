import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import {
  buttonClass,
  cardClass,
  formErrorClass,
  headingClass,
  inputClass,
  labelClass,
  noticeClass,
} from "@/components/forms";
import ProductFields from "../ProductFields";
import VariantRows from "../VariantRows";
import { createProductAction } from "../actions";

export const metadata: Metadata = {
  title: "New product",
  description: "Create a GADE product.",
};

export const dynamic = "force-dynamic";

/**
 * Create product (M2; variant rows rebuilt 2026-12-03). Product
 * fields plus a dynamic set of variant rows (VariantRows — add and
 * remove as needed, SKUs auto-suggested from colour + size); empty
 * rows are skipped. Variant prices are typed in rupees and
 * converted to integer paisa by the action; initial stock goes
 * through the inventory service (reason "initial").
 */
export default async function AdminNewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const { notice, error } = await searchParams;

  if (!hasPermission(user, "catalog.manage")) {
    return (
      <div>
        <h1 className={headingClass}>New product</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage the catalog (catalog.manage).
        </p>
      </div>
    );
  }

  const categories = await catalog.listCategories(false);

  return (
    <div>
      <h1 className={headingClass}>New product</h1>
      <p className="mt-2 text-sm text-medium-grey">
        <Link href="/admin/products" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
          Back to products
        </Link>
      </p>

      {notice ? (
        <p className={`${noticeClass} mt-6`} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      <form action={createProductAction} encType="multipart/form-data" className="mt-8 flex flex-col gap-8">
        <section className={cardClass} aria-label="Product details">
          <h2 className="text-lg font-semibold text-black">Details</h2>
          <div className="mt-4">
            <ProductFields categories={categories} idPrefix="new" />
          </div>
        </section>

        <section className={cardClass} aria-label="Variants">
          <h2 className="text-lg font-semibold text-black">Variants</h2>
          <p className="mt-1 text-sm text-medium-grey">
            One row per size/colour combination. Price in rupees; initial
            stock is recorded as an opening stock movement. More variants
            can be added after saving.
          </p>
          <VariantRows />
        </section>

        <section className={cardClass} aria-label="Pictures">
          <h2 className="text-lg font-semibold text-black">Pictures</h2>
          <p className="mt-2 text-sm text-medium-grey">
            Up to 5 pictures. The first is the front and the second is
            the back. On the shop, hovering a product that has a back
            picture flips to it with a fade. All five are optional and
            can be changed later on the product page.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              "Front picture",
              "Back picture",
              "Extra picture 3",
              "Extra picture 4",
              "Extra picture 5",
            ].map((label, slot) => (
              <div key={label}>
                <label htmlFor={`product-image-${slot}`} className={labelClass}>
                  {label}
                </label>
                <input
                  id={`product-image-${slot}`}
                  name={`image${slot}`}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className={inputClass}
                />
              </div>
            ))}
          </div>
          <div className="mt-4">
            <label htmlFor="product-size-chart" className={labelClass}>
              Size chart picture (optional)
            </label>
            <input
              id="product-size-chart"
              name="sizeChart"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-medium-grey">
              Shown on the product page so customers can check their
              size. A video can be added from the product page after
              creating it.
            </p>
          </div>
        </section>

        <div>
          <button type="submit" className={buttonClass}>
            Create product
          </button>
        </div>
      </form>
    </div>
  );
}
