import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as catalog from "@/server/services/catalog";
import * as reviewsService from "@/server/services/reviews";
import { getCurrentUser } from "@/server/auth/session";
import { submitReviewAction } from "@/app/actions/reviews";
import { inputClass, labelClass } from "@/components/forms";
import { PRODUCT_DELIVERY_RETURNS } from "@/lib/storefront";
import { effectiveColours } from "@/lib/card-colours";
import ProductCard from "@/components/storefront/ProductCard";
import ProductView from "@/components/storefront/ProductView";
import ScrollToTop from "@/components/storefront/ScrollToTop";
import SizeChart from "@/components/storefront/SizeChart";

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
  const description = product.description.slice(0, 160);
  const image = product.images[0]?.url;
  // Audit MAJ-12: product links are the most-shared pages in this
  // market — give them a real social card (image + title + summary).
  return {
    title: product.name,
    description,
    alternates: { canonical: `/shop/${product.slug}` },
    openGraph: {
      type: "website",
      title: `${product.name} · GADE`,
      description,
      url: `/shop/${product.slug}`,
      images: image ? [{ url: image, alt: product.name }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} · GADE`,
      description,
      images: image ? [image] : undefined,
    },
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
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ review?: string; reviewError?: string }>;
}) {
  const { slug } = await params;
  const { review: reviewNotice, reviewError } = await searchParams;
  const product = await catalog.getProductBySlug(slug);
  if (!product) {
    notFound();
  }
  const [reviews, related] = await Promise.all([
    catalog.getApprovedReviews(product.id),
    catalog.relatedProducts(product),
  ]);
  const summary = reviewsService.summarizeRatings(reviews.map((r) => r.rating));
  const currentUser = await getCurrentUser();
  // Exact stock counts are for admins and assigned staff only (owner
  // request, 2026-12-04); everyone else sees plain availability.
  const canSeeStock = Boolean(
    currentUser && currentUser.role !== "customer",
  );
  // Open reviews (owner change 2026-12-15): any signed-in customer
  // may review any product, published immediately. Guests get a
  // sign-in prompt; staff accounts manage reviews in admin instead.
  const canReview = currentUser?.role === "customer";
  const ownReview = canReview
    ? await reviewsService.getOwnReview(currentUser.id, product.id)
    : null;

  const colours = effectiveColours(product);
  const firstAvailable =
    product.variants.find((v) => v.isActive && v.stock > 0) ??
    product.variants.find((v) => v.isActive);
  const initialColour = firstAvailable?.colour ?? colours[0] ?? null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((image) => image.url),
    brand: { "@type": "Brand", name: "GADE" },
    ...(summary.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: summary.average.toFixed(1),
            reviewCount: summary.count,
          },
        }
      : {}),
    // A product can exist before any variant does (variants are
    // optional since 2026-12-03); the offers block only makes sense
    // once there is something to buy.
    ...(product.variants.length > 0
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "PKR",
            lowPrice: Math.min(...product.variants.map((v) => v.pricePaisa / 100)),
            highPrice: Math.max(...product.variants.map((v) => v.pricePaisa / 100)),
            offerCount: product.variants.length,
            availability: product.variants.some((v) => v.stock > 0)
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          },
        }
      : {}),
  };

  return (
    <div>
      <ScrollToTop />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          // Escape "<" so a product name/description containing
          // "</script>" cannot break out of the JSON-LD block (MIN-01).
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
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

      <ProductView
        images={product.images}
        videoUrl={product.videoUrl}
        productName={product.name}
        variants={product.variants}
        colours={colours}
        initialColour={initialColour}
        showStockCount={canSeeStock}
        header={
          <>
            <h1 className="text-2xl font-bold tracking-tight text-black sm:text-3xl">
              {product.name}
            </h1>
            <p className="mt-1 text-xs tracking-wide text-medium-grey uppercase">
              {product.category.name}
            </p>
          </>
        }
        details={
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
              {product.sizeChartUrl ? (
                <details className="group border-t border-charcoal/15 py-3.5">
                  <summary className="flex cursor-pointer items-center justify-between text-[11px] font-semibold tracking-[0.2em] text-black uppercase">
                    Size chart
                    <span aria-hidden="true" className="text-medium-grey transition-transform duration-200 group-open:rotate-180">▾</span>
                  </summary>
                  <SizeChart url={product.sizeChartUrl} productName={product.name} />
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
        }
      />

      <section id="reviews" aria-label="Reviews" className="mt-10 sm:mt-14">
        <h2 className="text-xl font-bold tracking-tight text-black">
          Reviews
        </h2>
        {reviewNotice === "thanks" ? (
          <p className="mt-4 border border-charcoal/25 bg-light-grey px-4 py-3 text-sm text-charcoal" role="status">
            Thank you. Your review is now published below.
          </p>
        ) : null}
        {reviewError ? (
          <p className="mt-4 border border-black bg-white px-4 py-3 text-sm font-medium text-black" role="alert">
            {reviewError}
          </p>
        ) : null}
        {reviews.length > 0 ? (
          <div className="mt-5 flex flex-col gap-6 border border-charcoal/20 bg-white p-5 sm:flex-row sm:items-center">
            <div className="text-center sm:w-40">
              <p className="text-4xl font-extrabold text-black">
                {summary.average.toFixed(1)}
              </p>
              <Stars rating={Math.round(summary.average)} />
              <p className="mt-1 text-xs text-medium-grey">
                {summary.count} review{summary.count === 1 ? "" : "s"}
              </p>
            </div>
            <ul className="flex-1 space-y-1.5">
              {summary.distribution.map((count, index) => (
                <li key={index} className="flex items-center gap-3 text-xs text-charcoal">
                  <span className="w-6 shrink-0">{5 - index} ★</span>
                  <span className="h-2 flex-1 bg-light-grey">
                    <span
                      className="block h-full bg-black"
                      style={{ width: `${summary.count ? (count / summary.count) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="w-6 shrink-0 text-right">{count}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-medium-grey">
            No reviews yet. Be the first to review this product.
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
                {review.photoUrls.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {review.photoUrls.map((url) => (
                      <div key={url} className="relative h-32 w-32 bg-light-grey">
                        <Image
                          src={url}
                          alt={`Photo from ${review.authorName ?? "a customer"}'s review`}
                          fill
                          className="object-cover"
                          sizes="128px"
                        />
                      </div>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {ownReview && ownReview.status !== "approved" ? (
          <p className="mt-4 text-sm text-medium-grey" role="status">
            {ownReview.status === "pending"
              ? "Your review is waiting to be published. Updating it below publishes it straight away."
              : "Your review is currently hidden. Updating it below publishes it again."}
          </p>
        ) : null}

        {canReview ? (
          <form
            action={submitReviewAction}
            encType="multipart/form-data"
            className="mt-6 border border-charcoal/20 bg-white p-5"
          >
            <h3 className="text-base font-bold text-black">
              {ownReview ? "Edit your review" : "Write a review"}
            </h3>
            <input type="hidden" name="productId" value={product.id} />
            <input type="hidden" name="slug" value={product.slug} />
            <fieldset className="mt-4">
              <legend className={labelClass}>Your rating</legend>
              <div className="mt-1 flex flex-wrap gap-4">
                {[5, 4, 3, 2, 1].map((value) => (
                  <label key={value} className="flex items-center gap-1.5 text-sm text-charcoal">
                    <input
                      type="radio"
                      name="rating"
                      value={value}
                      required
                      defaultChecked={ownReview?.rating === value}
                      className="h-4 w-4 accent-black"
                    />
                    {value} ★
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4">
              <label htmlFor="review-body" className={labelClass}>
                Your review (optional)
              </label>
              <textarea
                id="review-body"
                name="body"
                rows={4}
                defaultValue={ownReview?.body ?? ""}
                className={inputClass}
                placeholder="How is the fit, the fabric, the quality?"
              />
            </div>
            <div className="mt-4">
              <label htmlFor="review-photos" className={labelClass}>
                Photos (up to 3, optional)
              </label>
              <input
                id="review-photos"
                name="photos"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              className="mt-5 bg-black px-6 py-3 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-opacity duration-200 hover:opacity-85"
            >
              {ownReview ? "Update review" : "Submit review"}
            </button>
          </form>
        ) : !currentUser ? (
          <p className="mt-6 border border-charcoal/20 bg-white p-5 text-sm text-charcoal">
            <Link
              href={`/login?next=${encodeURIComponent(`/shop/${product.slug}`)}`}
              className="font-semibold text-black underline underline-offset-4 transition-opacity duration-200 hover:opacity-70"
            >
              Sign in
            </Link>{" "}
            to write a review. Anyone with a GADE account can review any
            product.
          </p>
        ) : (
          <p className="mt-6 text-sm text-medium-grey">
            You are signed in with a staff account. Reviews are written
            from customer accounts and managed in admin.
          </p>
        )}
      </section>

      {related.length > 0 ? (
        <section aria-label="Related products" className="mt-10 sm:mt-14">
          <h2 className="text-xl font-bold tracking-tight text-black">
            You may also like
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-4 lg:grid-cols-4">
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
