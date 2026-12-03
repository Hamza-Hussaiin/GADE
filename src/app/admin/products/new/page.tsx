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
  noticeClass,
} from "@/components/forms";
import ProductFields from "../ProductFields";
import NewProductSections from "../NewProductSections";
import { createProductAction } from "../actions";

export const metadata: Metadata = {
  title: "New product",
  description: "Create a GADE product.",
};

export const dynamic = "force-dynamic";

/**
 * Create product (M2; rebuilt around colours 2026-12-03). General
 * details first, then the colour-driven sections (NewProductSections:
 * the Colours list, one picture group per colour, and variant rows
 * that start empty and grow only via Add variant — a product with no
 * variants saves fine). Variant prices are typed in rupees and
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

        <NewProductSections />

        <div>
          <button type="submit" className={buttonClass}>
            Create product
          </button>
        </div>
      </form>
    </div>
  );
}
