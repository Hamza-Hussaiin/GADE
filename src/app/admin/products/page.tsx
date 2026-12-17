import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import { formatPKR } from "@/lib/money";
import {
  buttonClass,
  formErrorClass,
  headingClass,
} from "@/components/forms";
import SavedNotice from "@/components/SavedNotice";
import Image from "next/image";
import { BagIcon } from "@/components/icons";
import { setProductActiveAction } from "./actions";

export const metadata: Metadata = {
  title: "Products",
  description: "GADE catalog products.",
};

export const dynamic = "force-dynamic";

/**
 * Product admin list (M2). Guarded by `catalog.manage`. Prices are
 * integer paisa in storage and shown via formatPKR.
 */
export default async function AdminProductsPage({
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
        <h1 className={headingClass}>Products</h1>
        <p className={`${formErrorClass} mt-6`} role="alert">
          You do not have permission to manage the catalog (catalog.manage).
        </p>
      </div>
    );
  }

  const products = await catalog.listProductsAdmin();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={headingClass}>Products</h1>
        <Link href="/admin/products/new" className={buttonClass}>
          New product
        </Link>
      </div>
      <p className="mt-2 text-sm text-medium-grey">
        Stock changes only happen on the Inventory page, never by
        editing a product. Every change is audit-logged.
      </p>

      {notice ? <SavedNotice text={notice} className="mt-6" /> : null}
      {error ? (
        <p className={`${formErrorClass} mt-6`} role="alert">
          {error}
        </p>
      ) : null}

      {products.length === 0 ? (
        <p className="mt-8 text-sm text-medium-grey">
          No products yet. Create the first one. Saving needs a
          connected database.
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto border border-charcoal/20 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal/20 text-xs tracking-wide text-medium-grey uppercase">
                <th className="px-4 py-3 font-medium">Picture</th>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Variants</th>
                <th className="px-4 py-3 font-medium">Total stock</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/10">
              {products.map((product) => (
                <tr key={product.id} className="transition-colors duration-200 hover:bg-light-grey/60">
                  <td className="px-4 py-3">
                    <Link href={`/admin/products/${product.id}`} className="block h-14 w-12 shrink-0 overflow-hidden bg-light-grey">
                      {product.imageUrl ? (
                        <Image
                          src={product.imageUrl}
                          alt={product.name}
                          width={48}
                          height={56}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-medium-grey">
                          <BagIcon className="h-5 w-5" />
                        </span>
                      )}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/products/${product.id}`}
                      className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
                    >
                      {product.name}
                    </Link>
                    <span className="block text-xs text-medium-grey">
                      /shop/{product.slug}
                    </span>
                    {product.discountPercent > 0 ? (
                      <span className="mt-1 inline-block bg-light-grey px-1.5 py-0.5 text-[11px] font-semibold text-black">
                        -{product.discountPercent}% discount
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">{product.categoryName}</td>
                  <td className="px-4 py-3">{product.variantCount}</td>
                  <td className="px-4 py-3">{product.totalStock}</td>
                  <td className="px-4 py-3">
                    {product.isActive ? (
                      <span className="bg-black px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-white uppercase">
                        Active
                      </span>
                    ) : (
                      <span className="border border-charcoal/30 px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-charcoal uppercase">
                        Inactive
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                    <Link
                      href={`/admin/products/${product.id}`}
                      className="bg-black px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-white uppercase transition-opacity duration-200 hover:opacity-80"
                    >
                      Edit
                    </Link>
                    <form action={setProductActiveAction}>
                      <input type="hidden" name="id" value={product.id} />
                      <input
                        type="hidden"
                        name="isActive"
                        value={product.isActive ? "false" : "true"}
                      />
                      <button
                        type="submit"
                        className="border border-charcoal/30 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-black uppercase transition-colors duration-200 hover:bg-black hover:text-white"
                      >
                        {product.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-medium-grey">
        Prices are stored in integer paisa and displayed with formatPKR
        (for example {formatPKR(249900)}).
      </p>
    </div>
  );
}
