import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as catalog from "@/server/services/catalog";
import * as reviewsService from "@/server/services/reviews";
import { getCurrentUser } from "@/server/auth/session";
import { submitReviewAction } from "@/app/actions/reviews";
import ReviewForm from "./ReviewForm";
import { PRODUCT_DELIVERY_RETURNS } from "@/lib/storefront";
import { effectiveColours } from "@/lib/card-colours";
import Stars from "@/components/Stars";
import { StarIcon } from "@/components/icons";
import ProductCard from "@/components/storefront/ProductCard";
import ProductView from "@/components/storefront/ProductView";
import ScrollToTop from "@/components/storefront/ScrollToTop";
import SizeChart from "@/components/storefront/SizeChart";
import JsonLd from "@/components/JsonLd";
import {
  NO_INDEX_ROBOTS,
  breadcrumbJsonLd,
  buildSeoMetadata,
  productJsonLd,
  productSeoDescription,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await catalog.getProductBySlug(slug);
  if (!product) {
    return { title: "Product not found", robots: NO_INDEX_ROBOTS };
  }
  const image = product.images[0];
  // Product links are the most-shared pages in this market, so they
  // carry a complete social card. The og:type=product and price meta
  // tags are rendered by the page because Next's Metadata type has no
  // product Open Graph variant.
  return buildSeoMetadata({
    title: `${product.name} · GADE`,
    description: productSeoDescription(product),
    path: `/shop/${product.slug}`,
    image: image?.url,
    imageAlt: image?.alt?.trim() || `${product.name} by GADE`,
    omitOpenGraphType: true,
  });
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
  const [reviews, related, ratingSummary] = await Promise.all([
    catalog.getApprovedReviews(product.id),
    catalog.relatedProducts(product),
    reviewsService.getRatingSummary(product.id),
  ]);
  // The list is capped at the latest reviews for display; the
  // average and count always cover every published review.
  const summary =
    ratingSummary ??
    reviewsService.summarizeRatings(reviews.map((r) => r.rating));
  const relatedRatings = await reviewsService.getCardRatings(
    related.map((item) => item.id),
  );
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

  const activeVariants = product.variants.filter((variant) => variant.isActive);
  // The social card price is the price customers pay, discount
  // applied, matching the structured data offers.
  const lowestPricePaisa = catalog.productPricePaisa(product);
  const inStock = activeVariants.some((variant) => variant.stock > 0);
  const imagesWithAlt = product.images.map((image, index) => ({
    ...image,
    alt:
      image.alt?.trim() ||
      `${product.name}${image.colour ? ` in ${image.colour}` : ""}, photo ${index + 1}`,
  }));

  return (
    <div>
      <ScrollToTop />
      <meta property="og:type" content="product" />
      {lowestPricePaisa !== null ? (
        <>
          <meta
            property="product:price:amount"
            content={String(lowestPricePaisa / 100)}
          />
          <meta property="product:price:currency" content="PKR" />
          <meta
            property="product:availability"
            content={inStock ? "in stock" : "out of stock"}
          />
        </>
      ) : null}
      <JsonLd data={productJsonLd(product, summary)} />
      <JsonLd data={breadcrumbJsonLd(product)} />
      <nav aria-label="Breadcrumb" className="text-sm text-medium-grey">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <li>
            <Link href="/" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/shop" className="font-semibold text-black transition-opacity duration-200 hover:opacity-70">
              Shop GADE clothing
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href={`/shop?category=${product.category.slug}`}
              className="font-semibold text-black transition-opacity duration-200 hover:opacity-70"
            >
              {product.category.name}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <ProductView
        images={imagesWithAlt}
        videoUrl={product.videoUrl}
        productName={product.name}
        variants={product.variants}
        colours={colours}
        initialColour={initialColour}
        discountPercent={product.discountPercent}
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
        {summary.count > 0 ? (
          <div className="mt-5 flex flex-col gap-6 border border-charcoal/20 bg-white p-5 sm:flex-row sm:items-center">
            <div className="text-center sm:w-40">
              <p className="text-4xl font-extrabold text-black">
                {summary.average.toFixed(1)}
              </p>
              <div className="mt-1.5">
                <Stars rating={summary.average} starClassName="h-5 w-5" />
              </div>
              <p className="mt-1 text-xs text-medium-grey">
                {summary.count} review{summary.count === 1 ? "" : "s"}
              </p>
            </div>
            <ul className="flex-1 space-y-1.5">
              {summary.distribution.map((count, index) => (
                <li key={index} className="flex items-center gap-3 text-xs text-charcoal">
                  <span className="flex w-8 shrink-0 items-center gap-1">
                    {5 - index}
                    <StarIcon filled className="h-3.5 w-3.5 text-black" />
                    <span className="sr-only">stars</span>
                  </span>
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
        {summary.count === 0 ? (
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
                  <span className="text-sm font-medium break-words text-black">
                    {review.authorName ?? "GADE customer"}
                  </span>
                  <span className="text-xs text-medium-grey">
                    {formatDate(review.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-sm break-words text-charcoal">{review.body}</p>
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
        {summary.count > reviews.length ? (
          <p className="mt-3 text-sm text-medium-grey">
            Showing the latest {reviews.length} of {summary.count} reviews.
          </p>
        ) : null}

        {ownReview && ownReview.status !== "approved" ? (
          <p className="mt-4 text-sm text-medium-grey" role="status">
            {ownReview.status === "pending"
              ? "Your review is waiting to be published. Updating it below publishes it straight away."
              : "Your review is currently hidden. Updating it below publishes it again."}
          </p>
        ) : null}

        {canReview ? (
          <ReviewForm
            action={submitReviewAction}
            productId={product.id}
            slug={product.slug}
            ownReview={
              ownReview
                ? {
                    rating: ownReview.rating,
                    body: ownReview.body,
                    photoUrls:
                      ownReview.photoUrls.length > 0
                        ? ownReview.photoUrls
                        : ownReview.photoUrl
                          ? [ownReview.photoUrl]
                          : [],
                  }
                : null
            }
          />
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
                <ProductCard
                  product={item}
                  rating={relatedRatings.get(item.id) ?? null}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
