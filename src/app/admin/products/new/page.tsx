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
import { createProductAction } from "../actions";

export const metadata: Metadata = {
  title: "New product",
  description: "Create a GADE product.",
};

export const dynamic = "force-dynamic";

const VARIANT_ROWS = [0, 1, 2, 3, 4];

/**
 * Create product (M2). Product fields plus up to five variant rows;
 * empty rows are skipped. Variant prices are typed in rupees and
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
          <div className="mt-4 flex flex-col gap-4">
            {VARIANT_ROWS.map((row) => (
              <fieldset
                key={row}
                className="grid gap-3 border border-charcoal/20 p-4 sm:grid-cols-6"
              >
                <legend className="px-1 text-xs font-medium tracking-wide text-medium-grey uppercase">
                  Variant {row + 1}
                </legend>
                <div className="sm:col-span-2">
                  <label htmlFor={`v${row}-sku`} className={labelClass}>
                    SKU
                  </label>
                  <input
                    id={`v${row}-sku`}
                    name={`v${row}.sku`}
                    className={inputClass}
                    placeholder="TEE-BLK-M"
                  />
                </div>
                <div>
                  <label htmlFor={`v${row}-size`} className={labelClass}>
                    Size
                  </label>
                  <input
                    id={`v${row}-size`}
                    name={`v${row}.size`}
                    className={inputClass}
                    placeholder="M"
                  />
                </div>
                <div>
                  <label htmlFor={`v${row}-colour`} className={labelClass}>
                    Colour
                  </label>
                  <input
                    id={`v${row}-colour`}
                    name={`v${row}.colour`}
                    className={inputClass}
                    placeholder="Black"
                  />
                </div>
                <div>
                  <label htmlFor={`v${row}-price`} className={labelClass}>
                    Price (PKR)
                  </label>
                  <input
                    id={`v${row}-price`}
                    name={`v${row}.price`}
                    inputMode="decimal"
                    className={inputClass}
                    placeholder="2,499"
                  />
                </div>
                <div>
                  <label htmlFor={`v${row}-stock`} className={labelClass}>
                    Initial stock
                  </label>
                  <input
                    id={`v${row}-stock`}
                    name={`v${row}.stock`}
                    type="number"
                    min={0}
                    defaultValue={0}
                    className={inputClass}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-charcoal sm:col-span-6">
                  <input
                    type="checkbox"
                    name={`v${row}.active`}
                    defaultChecked
                  />
                  Variant active
                </label>
              </fieldset>
            ))}
          </div>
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
