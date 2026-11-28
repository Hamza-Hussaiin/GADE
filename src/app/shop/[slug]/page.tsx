import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as catalog from "@/server/services/catalog";
import { PRODUCT_DELIVERY_RETURNS } from "@/lib/storefront";
import ProductCard from "@/components/storefront/ProductCard";
import ProductGallery from "@/components/storefront/ProductGallery";
import ProductPurchase from "@/components/storefront/ProductPurchase";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await catalog.getProductBySlug(slug);
  if (!product) {
    return { title: "Product not found" };
  }
  return {
    title: product.name,
    description: product.description.slice(0, 160),
  };
}

function Stars({ rating }: { rating: number }) {
  return (
    <span aria-label={`Rated ${rating} out of 5`} className="text-black">
      {"★".repeat(rating)}
      <span className="text-medium-grey">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    timeZone: "Asia/Karachi",
    dateStyle: "medium",
  });
}

/**
 * Product page (M3, TRACK.md visitor flow step 4): gallery, variant
 * selectors with stock, price, fabric, care notes, size guide,
 * delivery & returns summary, approved reviews with photos, and
 * related products.
 */
export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await catalog.getProductBySlug(slug);
  if (!product) {
    notFound();
  }
  const [reviews, related] = await Promise.all([
    catalog.getApprovedReviews(product.id),
    catalog.relatedProducts(product),
  ]);

  return (
    <div>
      <p className="text-sm text-medium-grey">
        <Link href="/shop" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
          Shop
        </Link>{" "}
        /{" "}
        <Link
          href={`/shop?category=${product.category.slug}`}
          className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
        >
          {product.category.name}
        </Link>{" "}
        / {product.name}
      </p>

      <div className="mt-6 grid gap-10 lg:grid-cols-2">
        <ProductGallery images={product.images} productName={product.name} />

        <div className="lg:sticky lg:top-6 lg:self-start">
          <h1 className="text-3xl font-bold tracking-tight text-black">
            {product.name}
          </h1>
          <p className="mt-1 text-xs tracking-wide text-medium-grey uppercase">
            {product.category.name}
          </p>
          <div className="mt-4 border-t border-charcoal/20 pt-4">
            <ProductPurchase variants={product.variants} />
          </div>

          <div className="mt-8 text-sm leading-6 text-charcoal">
            <p>{product.description}</p>
            <div className="mt-6">
              {product.fabric ? (
                <details className="group border-t border-charcoal/15 py-3.5">
                  <summary className="flex cursor-pointer items-center justify-between text-[11px] font-semibold tracking-[0.2em] text-black uppercase">
                    Fabric
                    <span aria-hidden="true" className="text-medium-grey transition-transform duration-200 group-open:rotate-180">▾</span>
                  </summary>
                  <p className="pt-3">{product.fabric}</p>
                </details>
              ) : null}
              {product.careNotes ? (
                <details className="group border-t border-charcoal/15 py-3.5">
                  <summary className="flex cursor-pointer items-center justify-between text-[11px] font-semibold tracking-[0.2em] text-black uppercase">
                    Care
                    <span aria-hidden="true" className="text-medium-grey transition-transform duration-200 group-open:rotate-180">▾</span>
                  </summary>
                  <p className="pt-3">{product.careNotes}</p>
                </details>
              ) : null}
              {product.sizeGuide ? (
                <details className="group border-t border-charcoal/15 py-3.5">
                  <summary className="flex cursor-pointer items-center justify-between text-[11px] font-semibold tracking-[0.2em] text-black uppercase">
                    Size guide
                    <span aria-hidden="true" className="text-medium-grey transition-transform duration-200 group-open:rotate-180">▾</span>
                  </summary>
                  <p className="pt-3">{product.sizeGuide}</p>
                </details>
              ) : null}
              <details className="group border-t border-b border-charcoal/15 py-3.5">
                <summary className="flex cursor-pointer items-center justify-between text-[11px] font-semibold tracking-[0.2em] text-black uppercase">
                  Delivery &amp; returns
                  <span aria-hidden="true" className="text-medium-grey transition-transform duration-200 group-open:rotate-180">▾</span>
                </summary>
                <p className="pt-3">{PRODUCT_DELIVERY_RETURNS}</p>
              </details>
            </div>
          </div>
        </div>
      </div>

      <section aria-label="Reviews" className="mt-14">
        <h2 className="text-xl font-bold tracking-tight text-black">
          Reviews
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-medium-grey">
            No reviews yet. Be the first to review this product after
            your order is delivered.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {reviews.map((review) => (
              <li
                key={review.id}
                className="border border-charcoal/20 bg-white p-5"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <Stars rating={review.rating} />
                  <span className="text-sm font-medium text-black">
                    {review.authorName ?? "GADE customer"}
                  </span>
                  <span className="text-xs text-medium-grey">
                    {formatDate(review.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-charcoal">{review.body}</p>
                {review.photoUrl ? (
                  <div className="relative mt-3 h-32 w-32 bg-light-grey">
                    <Image
                      src={review.photoUrl}
                      alt={`Photo from ${review.authorName ?? "a customer"}'s review`}
                      fill
                      className="object-cover"
                      sizes="128px"
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {related.length > 0 ? (
        <section aria-label="Related products" className="mt-14">
          <h2 className="text-xl font-bold tracking-tight text-black">
            You may also like
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {related.map((item) => (
              <li key={item.id}>
                <ProductCard product={item} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
