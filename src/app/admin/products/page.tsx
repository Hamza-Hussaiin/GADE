import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import * as catalog from "@/server/services/catalog";
import {
  badgeMutedClass,
  badgeSolidClass,
  buttonClass,
  emptyStateClass,
  formErrorClass,
  headingClass,
  pageIntroClass,
  smallButtonClass,
  smallSecondaryButtonClass,
  tableClass,
  tableHeadRowClass,
  tableRowClass,
  tableWrapClass,
  tdClass,
  thClass,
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
      <p className={pageIntroClass}>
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
        <p className={`${emptyStateClass} mt-8`}>
          No products yet. Create the first one to start selling.
        </p>
      ) : (
        <div className={`${tableWrapClass} mt-8`}>
          <table className={`${tableClass} min-w-[760px]`}>
            <thead>
              <tr className={tableHeadRowClass}>
                <th className={thClass}>Picture</th>
                <th className={thClass}>Product</th>
                <th className={thClass}>Category</th>
                <th className={thClass}>Variants</th>
                <th className={thClass}>Total stock</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id} className={tableRowClass}>
                  <td className={tdClass}>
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
                  <td className={tdClass}>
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
                  <td className={`${tdClass} whitespace-nowrap text-charcoal`}>{product.categoryName}</td>
                  <td className={`${tdClass} text-right text-charcoal`}>{product.variantCount}</td>
                  <td className={`${tdClass} text-right font-semibold text-black`}>{product.totalStock}</td>
                  <td className={tdClass}>
                    {product.isActive ? (
                      <span className={badgeSolidClass}>Active</span>
                    ) : (
                      <span className={badgeMutedClass}>Inactive</span>
                    )}
                  </td>
                  <td className={tdClass}>
                    <div className="flex items-center gap-3">
                    <Link
                      href={`/admin/products/${product.id}`}
                      className={smallButtonClass}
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
                        className={smallSecondaryButtonClass}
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

    </div>
  );
}
